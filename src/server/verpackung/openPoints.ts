import type { Actor } from '../policy.ts';
import type { BookingSource, ComponentSource, Db, OpenPointKind } from '../db.ts';
import { audit } from '../audit.ts';
import { notFound, Problem } from '../http/problem.ts';
import { parseMassText, readingsOf, type DecideBody, type OpenPointDto } from '../../shared/verpackung/ledger.ts';
import { writeBooking } from './book.ts';
import { assertCodeForYear } from './codes.ts';
import { roundKg } from './round.ts';
import { storedSum } from './sum.ts';

type Scope = { year: number; systemId?: string | null };

interface ComponentRow {
  id: string;
  name: string;
  pack_id: string;
  material_code: string;
  milligrams: number | null;
  source: ComponentSource;
  organization_id: string;
}

/** Kilogram text of one material after one rounding. A missing sum is 0,000, which both files omit as a line. */
export function storedText(rows: { materialCode: string; milligrams: number }[], materialCode: string) {
  return storedSum(rows).find((row) => row.materialCode === materialCode)?.massText ?? '0,000';
}

/** Signed difference of two stored texts, rounded once. Null when they already match. */
export function differenceText(typed: string, stored: string) {
  if (typed === stored) return null;
  const typedMg = parseMassText(typed);
  const storedMg = parseMassText(stored);
  if (typedMg === null || storedMg === null) return null;
  return roundKg(typedMg - storedMg).massText;
}

function shapeOf(point: { order_line_id: string | null; shipment_id: string | null }): OpenPointDto['shape'] {
  if (point.order_line_id && point.shipment_id) return 'both';
  if (point.order_line_id) return 'line';
  if (point.shipment_id) return 'shipment';
  return 'none';
}

function bookable(kind: OpenPointKind, point: { order_line_id: string | null; shipment_id: string | null }, component: ComponentRow | undefined) {
  if (kind === 'foreign' || kind === 'intra_year') return false;
  if (!component || component.milligrams == null || component.source === 'none') return false;
  return shapeOf(point) !== 'both';
}

async function bookingRows(db: Db, organizationId: string, year: number) {
  return db.selectFrom('booking').select(['system_id', 'material_code', 'milligrams']).where('organization_id', '=', organizationId).where('year', '=', year).execute();
}

/**
 * A typed quantity that is not the stored sum blocks both files, whether or not its open point is still open.
 * An open point with `blocks_export` blocks both files too. A missing weight without that flag stays out of the sum only.
 */
export async function filesBlocked(db: Db, organizationId: string, scope: Scope) {
  let points = db.selectFrom('open_point').select('id')
    .where('organization_id', '=', organizationId)
    .where('status', '=', 'open')
    .where('blocks_export', '=', true)
    .where((eb) => eb.or([eb('year', 'is', null), eb('year', '=', scope.year)]));
  if (scope.systemId === null) points = points.where('system_id', 'is', null);
  else if (typeof scope.systemId === 'string') points = points.where((eb) => eb.or([eb('system_id', 'is', null), eb('system_id', '=', scope.systemId!)]));
  if (await points.executeTakeFirst()) return true;
  if (scope.systemId === null) return false;

  let typed = db.selectFrom('typed_quantity').select(['system_id', 'material_code', 'mass_text']).where('organization_id', '=', organizationId).where('year', '=', scope.year);
  if (typeof scope.systemId === 'string') typed = typed.where('system_id', '=', scope.systemId);
  const typedRows = await typed.execute();
  if (!typedRows.length) return false;
  const bookings = await bookingRows(db, organizationId, scope.year);
  return typedRows.some((row) => storedText(bookings.filter((b) => b.system_id === row.system_id).map((b) => ({ materialCode: b.material_code, milligrams: b.milligrams })), row.material_code) !== row.mass_text);
}

/** Keeps one open mismatch per system, year and material. Aligning the text removes it. Deciding is not done here. */
export async function ensureMismatches(db: Db, organizationId: string, year: number) {
  const typed = await db.selectFrom('typed_quantity').selectAll().where('organization_id', '=', organizationId).where('year', '=', year).execute();
  if (!typed.length) return;
  const bookings = await bookingRows(db, organizationId, year);
  for (const row of typed) {
    const stored = storedText(bookings.filter((b) => b.system_id === row.system_id).map((b) => ({ materialCode: b.material_code, milligrams: b.milligrams })), row.material_code);
    const open = await db.selectFrom('open_point').select('id')
      .where('organization_id', '=', organizationId)
      .where('kind', '=', 'mismatch')
      .where('status', '=', 'open')
      .where('system_id', '=', row.system_id)
      .where('year', '=', year)
      .where('material_code', '=', row.material_code)
      .executeTakeFirst();
    if (stored === row.mass_text) {
      if (open) await db.deleteFrom('open_point').where('id', '=', open.id).where('organization_id', '=', organizationId).execute();
      continue;
    }
    if (!open) {
      await db.insertInto('open_point').values({
        organization_id: organizationId,
        kind: 'mismatch',
        blocks_export: true,
        status: 'open',
        year,
        material_code: row.material_code,
        system_id: row.system_id,
      }).execute();
    }
  }
}

async function mapsFor(db: Db, organizationId: string, points: { order_id: string | null; order_line_id: string | null; shipment_id: string | null; pack_component_id: string | null }[]) {
  const componentIds = [...new Set(points.map((p) => p.pack_component_id).filter((id): id is string => !!id))];
  const lineIds = [...new Set(points.map((p) => p.order_line_id).filter((id): id is string => !!id))];
  const shipmentIds = [...new Set(points.map((p) => p.shipment_id).filter((id): id is string => !!id))];
  const [components, lines, shipments] = await Promise.all([
    componentIds.length ? db.selectFrom('pack_component').selectAll().where('organization_id', '=', organizationId).where('id', 'in', componentIds).execute() : [],
    lineIds.length ? db.selectFrom('order_line').selectAll().where('organization_id', '=', organizationId).where('id', 'in', lineIds).execute() : [],
    shipmentIds.length ? db.selectFrom('shipment').selectAll().where('organization_id', '=', organizationId).where('id', 'in', shipmentIds).execute() : [],
  ]);
  const orderIds = [...new Set([
    ...points.map((p) => p.order_id).filter((id): id is string => !!id),
    ...lines.map((l) => l.order_id),
    ...shipments.map((s) => s.order_id),
  ])];
  const orders = orderIds.length ? await db.selectFrom('shop_order').selectAll().where('organization_id', '=', organizationId).where('id', 'in', orderIds).execute() : [];
  return {
    components: new Map(components.map((row) => [row.id, row])),
    lines: new Map(lines.map((row) => [row.id, row])),
    shipments: new Map(shipments.map((row) => [row.id, row])),
    orders: new Map(orders.map((row) => [row.id, row])),
  };
}

function orderOf(point: { order_id: string | null; order_line_id: string | null; shipment_id: string | null }, maps: Awaited<ReturnType<typeof mapsFor>>) {
  const direct = point.order_id ? maps.orders.get(point.order_id) : undefined;
  if (direct) return direct;
  const line = point.order_line_id ? maps.lines.get(point.order_line_id) : undefined;
  if (line) return maps.orders.get(line.order_id);
  const shipment = point.shipment_id ? maps.shipments.get(point.shipment_id) : undefined;
  return shipment ? maps.orders.get(shipment.order_id) : undefined;
}

async function toDto(db: Db, organizationId: string, year: number | null, points: {
  id: string; kind: OpenPointKind; status: 'open' | 'decided'; blocks_export: boolean; reason: string | null; year: number | null;
  material_code: string | null; system_id: string | null; order_id: string | null; order_line_id: string | null; shipment_id: string | null; pack_component_id: string | null;
}[]): Promise<OpenPointDto[]> {
  const maps = await mapsFor(db, organizationId, points);
  const bookings = year === null ? [] : await bookingRows(db, organizationId, year);
  const typed = year === null ? [] : await db.selectFrom('typed_quantity').selectAll().where('organization_id', '=', organizationId).where('year', '=', year).execute();
  return points.map((point) => {
    const component = point.pack_component_id ? maps.components.get(point.pack_component_id) : undefined;
    const order = orderOf(point, maps);
    const typedRow = point.kind === 'mismatch' && point.system_id && point.year
      ? typed.find((row) => row.system_id === point.system_id && row.material_code === point.material_code && row.year === point.year)
      : undefined;
    const stored = typedRow
      ? storedText(bookings.filter((b) => b.system_id === typedRow.system_id).map((b) => ({ materialCode: b.material_code, milligrams: b.milligrams })), typedRow.material_code)
      : null;
    return {
      id: point.id,
      kind: point.kind,
      status: point.status,
      blocksExport: point.blocks_export,
      reason: point.reason,
      year: point.year,
      materialCode: point.material_code,
      systemId: point.system_id,
      orderNumber: order?.external_number ?? null,
      destinationCountry: order?.destination_country ?? null,
      differenceText: typedRow && stored ? differenceText(typedRow.mass_text, stored) : null,
      packComponentId: point.pack_component_id,
      shape: shapeOf(point),
      bookable: bookable(point.kind, point, component),
    };
  });
}

export async function listOpenPoints(db: Db, organizationId: string, query: { status: 'open' | 'decided' | 'all'; year?: number }) {
  if (query.year !== undefined) await ensureMismatches(db, organizationId, query.year);
  else {
    const years = await db.selectFrom('typed_quantity').select('year').distinct().where('organization_id', '=', organizationId).execute();
    for (const row of years) await ensureMismatches(db, organizationId, row.year);
  }
  let rows = db.selectFrom('open_point').selectAll().where('organization_id', '=', organizationId);
  if (query.status !== 'all') rows = rows.where('status', '=', query.status);
  if (query.year !== undefined) rows = rows.where((eb) => eb.or([eb('year', 'is', null), eb('year', '=', query.year!)]));
  const points = await rows.execute();
  const byYear = new Map<number | null, typeof points>();
  for (const point of points) {
    const list = byYear.get(point.year) ?? [];
    list.push(point);
    byYear.set(point.year, list);
  }
  const items: OpenPointDto[] = [];
  for (const [year, group] of byYear) items.push(...await toDto(db, organizationId, year, group));
  items.sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
  return items;
}

export async function loadYear(db: Db, organizationId: string, year: number, systemId?: string) {
  await ensureMismatches(db, organizationId, year);
  let bookings = db.selectFrom('booking').selectAll().where('organization_id', '=', organizationId).where('year', '=', year);
  if (systemId) bookings = bookings.where('system_id', '=', systemId);
  const bookingRowsForYear = await bookings.orderBy('id').execute();
  const componentIds = [...new Set(bookingRowsForYear.map((row) => row.pack_component_id))];
  const lineIds = [...new Set(bookingRowsForYear.map((row) => row.order_line_id).filter((id): id is string => !!id))];
  const shipmentIds = [...new Set(bookingRowsForYear.map((row) => row.shipment_id).filter((id): id is string => !!id))];
  const [components, lines, shipments, systems, pieceComponents] = await Promise.all([
    componentIds.length ? db.selectFrom('pack_component').selectAll().where('organization_id', '=', organizationId).where('id', 'in', componentIds).execute() : [],
    lineIds.length ? db.selectFrom('order_line').selectAll().where('organization_id', '=', organizationId).where('id', 'in', lineIds).execute() : [],
    shipmentIds.length ? db.selectFrom('shipment').selectAll().where('organization_id', '=', organizationId).where('id', 'in', shipmentIds).execute() : [],
    db.selectFrom('packaging_system').select(['id', 'operator_id']).where('organization_id', '=', organizationId).orderBy('operator_id').execute(),
    db.selectFrom('pack_component').selectAll().where('organization_id', '=', organizationId).where('source', 'in', ['weighed', 'supplier_sheet']).where('milligrams', 'is not', null).where('superseded_at', 'is', null).orderBy('name').limit(500).execute(),
  ]);
  const orderIds = [...new Set([...lines.map((row) => row.order_id), ...shipments.map((row) => row.order_id)])];
  const orders = orderIds.length ? await db.selectFrom('shop_order').select(['id', 'external_number']).where('organization_id', '=', organizationId).where('id', 'in', orderIds).execute() : [];
  const packs = pieceComponents.length || components.length
    ? await db.selectFrom('pack').select(['id', 'name']).where('organization_id', '=', organizationId).where('id', 'in', [...new Set([...components.map((row) => row.pack_id), ...pieceComponents.map((row) => row.pack_id)])]).execute()
    : [];
  const componentById = new Map(components.map((row) => [row.id, row]));
  const packById = new Map(packs.map((row) => [row.id, row.name]));
  const lineById = new Map(lines.map((row) => [row.id, row]));
  const shipmentById = new Map(shipments.map((row) => [row.id, row]));
  const orderById = new Map(orders.map((row) => [row.id, row.external_number]));
  const operatorById = new Map(systems.map((row) => [row.id, row.operator_id]));

  const grouped = new Map<string | null, typeof bookingRowsForYear>();
  for (const row of bookingRowsForYear) {
    const list = grouped.get(row.system_id) ?? [];
    list.push(row);
    grouped.set(row.system_id, list);
  }
  const groups = [...grouped.entries()].map(([id, rows]) => {
    const sums = storedSum(rows.map((row) => ({ materialCode: row.material_code, milligrams: row.milligrams })));
    return {
      systemId: id,
      operatorId: id ? operatorById.get(id) ?? null : null,
      sums: sums.map((sum) => ({
        materialCode: sum.materialCode,
        milligramsRaw: sum.milligramsRaw,
        massText: sum.massText,
        sheetText: sum.massText,
        fileText: sum.massText,
        origins: rows.filter((row) => row.material_code === sum.materialCode).map((row) => {
          const component = componentById.get(row.pack_component_id);
          const line = row.order_line_id ? lineById.get(row.order_line_id) : undefined;
          const shipment = row.shipment_id ? shipmentById.get(row.shipment_id) : undefined;
          const orderId = line?.order_id ?? shipment?.order_id ?? null;
          return {
            bookingId: row.id,
            sourceKind: row.source_kind,
            milligrams: row.milligrams,
            count: row.count,
            packName: component ? packById.get(component.pack_id) ?? '' : '',
            componentName: component?.name ?? '',
            componentSource: component?.source ?? 'none',
            orderNumber: orderId ? orderById.get(orderId) ?? null : null,
            lineQuantity: line?.quantity ?? null,
          };
        }),
      })),
    };
  }).sort((a, b) => (a.operatorId ?? '￿').localeCompare(b.operatorId ?? '￿'));

  const held = await db.selectFrom('open_point').selectAll().where('organization_id', '=', organizationId).where('status', '=', 'open')
    .where((eb) => eb.or([eb('year', 'is', null), eb('year', '=', year)])).orderBy('id').execute();
  return {
    year,
    files: readingsOf(await filesBlocked(db, organizationId, { year, systemId })),
    groups,
    heldOut: await toDto(db, organizationId, year, systemId ? held.filter((point) => point.system_id === null || point.system_id === systemId) : held),
    systems: systems.map((row) => ({ id: row.id, operatorId: row.operator_id })),
    components: pieceComponents.flatMap((row) => row.milligrams == null || (row.source !== 'weighed' && row.source !== 'supplier_sheet') ? [] : [{
      id: row.id,
      name: row.name,
      packName: packById.get(row.pack_id) ?? '',
      materialCode: row.material_code,
      milligrams: row.milligrams,
      source: row.source,
    }]),
  };
}

function scaled(milligrams: number, count: number, sign: 1 | -1) {
  const value = milligrams * count * sign;
  if (!Number.isSafeInteger(value) || value === 0) throw new Problem(422, 'empty-booking', 'Eine Buchung braucht eine Menge ungleich null.');
  return value;
}

/** Saves a typed contract quantity. A difference becomes a mismatch and closes both files. Matching text removes that mismatch. */
export async function saveTypedQuantity(db: Db, actor: Actor, input: { year: number; systemId: string; materialCode: string; massText: string }) {
  if (parseMassText(input.massText) === null) throw new Problem(422, 'mass-text', 'Die Menge braucht drei Nachkommastellen und ein Komma.', 'Zum Beispiel 0,018.');
  assertCodeForYear(input.year, input.materialCode);
  const system = await db.selectFrom('packaging_system').select('id').where('id', '=', input.systemId).where('organization_id', '=', actor.organizationId).executeTakeFirst();
  if (!system) throw notFound('System');
  const saved = await db.insertInto('typed_quantity').values({
    organization_id: actor.organizationId,
    system_id: input.systemId,
    year: input.year,
    material_code: input.materialCode,
    mass_text: input.massText,
  }).onConflict((oc) => oc.columns(['organization_id', 'system_id', 'year', 'material_code']).doUpdateSet({ mass_text: input.massText })).returning(['id', 'mass_text']).executeTakeFirstOrThrow();
  await ensureMismatches(db, actor.organizationId, input.year);
  const bookings = await bookingRows(db, actor.organizationId, input.year);
  const stored = storedText(bookings.filter((row) => row.system_id === input.systemId).map((row) => ({ materialCode: row.material_code, milligrams: row.milligrams })), input.materialCode);
  return { id: saved.id, storedText: stored, differenceText: differenceText(input.massText, stored), files: readingsOf(await filesBlocked(db, actor.organizationId, { year: input.year, systemId: input.systemId })) };
}

/**
 * The only way to mark an open point decided. `book` and `credit` call `writeBooking`.
 * `leave-out` writes no booking. A foreign destination is never booked.
 */
export async function decideOpenPoint(db: Db, actor: Actor, id: string, body: DecideBody) {
  return db.transaction().execute(async (tx) => {
    const point = await tx.selectFrom('open_point').selectAll().where('id', '=', id).where('organization_id', '=', actor.organizationId).forUpdate().executeTakeFirst();
    if (!point) throw notFound('Offener Punkt');
    if (point.status !== 'open') throw new Problem(409, 'already-decided', 'Dieser Punkt ist schon entschieden.');
    if (point.kind === 'foreign' && body.outcome !== 'leave-out') {
      throw new Problem(422, 'foreign-stays-out', 'Ein anderes Zielland bleibt in beiden Dateien draußen.', 'Die App bucht diese Sendung nicht.');
    }
    if (point.kind === 'intra_year' && body.outcome !== 'leave-out') {
      throw new Problem(422, 'not-in-version-1', 'Die unterjährige Meldung schreibt Version 1 nicht.', 'HMM1 ist im Schema gültig. Version 1 schreibt den Code nicht.');
    }
    const year = body.year ?? point.year;
    const systemId = body.systemId === undefined ? point.system_id : body.systemId;
    if (body.outcome !== 'leave-out') {
      if (year == null) throw new Problem(422, 'year-required', 'Welches Datum das Jahr bestimmt, ist nicht gewählt.', 'Die App rät das Jahr nicht.');
      if (point.kind === 'second_system' && !systemId) throw new Problem(422, 'system-required', 'Ein zweites System braucht eine Zuordnung, sonst bleibt die Datei zu.');
      if (!point.pack_component_id) throw new Problem(422, 'booking-origin', 'Eine Buchung braucht einen Bestandteil mit Quelle.');
      const component = await tx.selectFrom('pack_component').selectAll().where('id', '=', point.pack_component_id).where('organization_id', '=', actor.organizationId).executeTakeFirst();
      if (!component || component.milligrams == null || component.source === 'none') throw new Problem(422, 'missing-weight', 'Ohne Gewicht entsteht keine Buchung.');
      if (systemId) {
        const system = await tx.selectFrom('packaging_system').select('id').where('id', '=', systemId).where('organization_id', '=', actor.organizationId).executeTakeFirst();
        if (!system) throw notFound('System');
      }
      const orderLineId = point.order_line_id;
      const shipmentId = point.shipment_id;
      let sourceKind: BookingSource;
      let count: number | null = null;
      let milligrams: number;
      if (body.outcome === 'credit') {
        if ((orderLineId === null) === (shipmentId === null)) throw new Problem(422, 'booking-origin', 'Eine Gutschrift braucht genau eine Auftragszeile oder eine Sendung.');
        sourceKind = 'credit';
        if (orderLineId) {
          const line = await tx.selectFrom('order_line').selectAll().where('id', '=', orderLineId).where('organization_id', '=', actor.organizationId).executeTakeFirst();
          if (!line) throw notFound('Auftragszeile');
          milligrams = scaled(component.milligrams, line.quantity, -1);
        } else {
          milligrams = scaled(component.milligrams, 1, -1);
        }
      } else if (orderLineId && !shipmentId) {
        const line = await tx.selectFrom('order_line').selectAll().where('id', '=', orderLineId).where('organization_id', '=', actor.organizationId).executeTakeFirst();
        if (!line) throw notFound('Auftragszeile');
        sourceKind = 'order_line';
        milligrams = scaled(component.milligrams, line.quantity, 1);
      } else if (shipmentId && !orderLineId) {
        const shipment = await tx.selectFrom('shipment').select('id').where('id', '=', shipmentId).where('organization_id', '=', actor.organizationId).executeTakeFirst();
        if (!shipment) throw notFound('Sendung');
        sourceKind = 'shipment';
        milligrams = component.milligrams;
      } else if (!orderLineId && !shipmentId) {
        if (!body.count) throw new Problem(422, 'booking-origin', 'Eine Stückrechnung braucht eine Stückzahl und keinen Auftrag.');
        sourceKind = 'piece';
        count = body.count;
        milligrams = scaled(component.milligrams, body.count, 1);
      } else {
        throw new Problem(422, 'booking-origin', 'Eine Buchung braucht genau eine Auftragszeile oder eine Sendung.');
      }
      await writeBooking(tx, actor, {
        year,
        systemId,
        materialCode: component.material_code,
        milligrams,
        sourceKind,
        orderLineId: sourceKind === 'piece' ? null : orderLineId,
        shipmentId: sourceKind === 'piece' ? null : shipmentId,
        packComponentId: component.id,
        count,
      });
    }
    await tx.updateTable('open_point').set({
      status: 'decided',
      reason: body.reason,
      blocks_export: false,
      year: year ?? point.year,
      system_id: systemId,
    }).where('id', '=', point.id).execute();
    await audit(tx, actor.organizationId, actor, {
      action: 'open_point.decided',
      entityType: 'open_point',
      entityId: point.id,
      diff: { status: ['open', 'decided'], kind: point.kind, outcome: body.outcome, year: year ?? null, materialCode: point.material_code },
    });
    if (year != null) await ensureMismatches(tx, actor.organizationId, year);
    const decided = await tx.selectFrom('open_point').selectAll().where('id', '=', point.id).executeTakeFirstOrThrow();
    const [dto] = await toDto(tx, actor.organizationId, decided.year, [decided]);
    return dto!;
  });
}
