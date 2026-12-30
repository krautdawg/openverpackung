import type { OpenPointKind } from '../../db.ts';
import type { Db } from '../../db.ts';
import type { Actor } from '../../policy.ts';
import { countryCode, financialStatusHeldOut, yearOf, yearsDiffer } from '../../../shared/verpackung/orders.ts';
import { writeBooking } from '../book.ts';
import { codeForYear } from '../codes.ts';

export interface OrderDraft {
  externalNumber: string | null;
  orderedOn: string | null;
  shippedOn: string | null;
  destinationCountry: string | null;
  financialStatus: string | null;
  fulfillmentStatus: string | null;
  yearUnclear: boolean;
  lines: { sku: string | null; quantity: number; requiresShipping: boolean }[];
  importId: string | null;
}

export interface AppliedOrder {
  id: string;
  bookingIds: string[];
  openPoints: OpenPointKind[];
  counted: boolean;
}

/** Refund, a cancelled or voided payment, a destination other than DE, an undecided country, or an unclear year: stored, not booked. A partial refund is not a refund. */
export function blockingKinds(input: Pick<OrderDraft, 'orderedOn' | 'shippedOn' | 'destinationCountry' | 'financialStatus' | 'yearUnclear'>): OpenPointKind[] {
  const kinds: OpenPointKind[] = [];
  if (input.yearUnclear || yearsDiffer(input.orderedOn, input.shippedOn) || (yearOf(input.orderedOn) === null && yearOf(input.shippedOn) === null)) kinds.push('year_unclear');
  if (financialStatusHeldOut(input.financialStatus)) kinds.push('refund');
  if (countryCode(input.destinationCountry) !== 'DE') kinds.push('foreign');
  return kinds;
}

const REASON: Partial<Record<OpenPointKind, string>> = {
  refund: 'Erstattung ohne Entscheidung, keine Buchung.',
  foreign: 'Zielland ist nicht DE oder nicht entschieden, keine Buchung.',
  year_unclear: 'Das Jahr ist nicht entschieden, keine Buchung.',
  missing_weight: 'Gewicht oder Quelle fehlt, keine Buchung für diesen Bestandteil.',
  code: 'Materialcode gilt in diesem Jahr nicht, keine Buchung für diesen Bestandteil.',
  second_system: 'Mehr als ein System, keine Zuordnung.',
};

/**
 * Inserts the order, then books it. writeBooking runs after the order rows exist, in the same transaction.
 * A French order and an undecided refund are stored and produce no booking.
 */
export async function applyOrder(tx: Db, actor: Actor, draft: OrderDraft): Promise<AppliedOrder> {
  const org = actor.organizationId;
  const blocks = blockingKinds(draft);
  const book = blocks.length === 0;
  const on = draft.orderedOn ?? draft.shippedOn;
  const year = yearOf(on);
  const order = await tx.insertInto('shop_order').values({
    organization_id: org,
    external_number: draft.externalNumber,
    ordered_on: draft.orderedOn,
    destination_country: countryCode(draft.destinationCountry),
    financial_status: draft.financialStatus,
    fulfillment_status: draft.fulfillmentStatus,
    import_id: draft.importId,
  }).returning('id').executeTakeFirstOrThrow();

  const lineIds: { id: string; sku: string | null; quantity: number; requiresShipping: boolean }[] = [];
  for (const line of draft.lines) {
    const row = await tx.insertInto('order_line').values({
      organization_id: org,
      order_id: order.id,
      sku: line.sku,
      quantity: line.quantity,
      requires_shipping: line.requiresShipping,
    }).returning('id').executeTakeFirstOrThrow();
    lineIds.push({ id: row.id, sku: line.sku, quantity: line.quantity, requiresShipping: line.requiresShipping });
  }

  const needsShipment = lineIds.some((l) => l.requiresShipping);
  let shipmentId: string | null = null;
  let counted = false;
  if (needsShipment) {
    const profile = await tx.selectFrom('packaging_profile').select('default_shipping_pack_id').where('organization_id', '=', org).executeTakeFirst();
    const packId = profile?.default_shipping_pack_id
      ? (await tx.selectFrom('pack').select('id').where('id', '=', profile.default_shipping_pack_id).where('organization_id', '=', org).executeTakeFirst())?.id ?? null
      : null;
    counted = book && !!packId;
    const shipment = await tx.insertInto('shipment').values({
      organization_id: org,
      order_id: order.id,
      shipped_on: draft.shippedOn ?? draft.orderedOn,
      pack_id: counted ? packId : null,
      counted,
    }).returning('id').executeTakeFirstOrThrow();
    shipmentId = shipment.id;
    if (book && !packId) await point(tx, org, 'missing_weight', order.id, null, shipmentId, null, null, year, 'Keine Versandpackung festgelegt, keine Buchung der Sendung.');
  }

  const bookingIds: string[] = [];
  if (book && on && year) {
    const systems = await tx.selectFrom('packaging_system').select('id')
      .where('organization_id', '=', org)
      .where('valid_from', '<=', on)
      .where((eb) => eb.or([eb('valid_to', 'is', null), eb('valid_to', '>=', on)]))
      .execute();
    if (systems.length > 1) await point(tx, org, 'second_system', order.id, null, shipmentId, null, null, year, REASON.second_system!);
    for (const line of lineIds) {
      if (!line.sku) continue;
      const packId = await productPack(tx, org, line.sku, on);
      if (packId === null) {
        await point(tx, org, 'missing_weight', order.id, line.id, null, null, null, year, REASON.missing_weight!);
        continue;
      }
      if (packId === 'tie') {
        await point(tx, org, 'missing_weight', order.id, line.id, null, null, null, year, 'Zwei Packungen passen zur SKU, keine Buchung.');
        continue;
      }
      const ids = await bookPack(tx, actor, { packId, on, year, quantity: line.quantity, sourceKind: 'order_line', shipmentId: null, orderLineId: line.id, importId: draft.importId, orderId: order.id, systemId: systems.length === 1 ? systems[0]!.id : null });
      bookingIds.push(...ids);
    }
    if (shipmentId && counted) {
      const profile = await tx.selectFrom('packaging_profile').select('default_shipping_pack_id').where('organization_id', '=', org).executeTakeFirst();
      if (profile?.default_shipping_pack_id) {
        const ids = await bookPack(tx, actor, {
          packId: profile.default_shipping_pack_id, on, year, quantity: 1, sourceKind: 'shipment', shipmentId, orderLineId: null,
          importId: draft.importId, orderId: order.id, systemId: systems.length === 1 ? systems[0]!.id : null,
        });
        bookingIds.push(...ids);
      }
    }
  }

  for (const kind of blocks) {
    const cancelled = kind === 'refund' && financialStatusHeldOut(draft.financialStatus) && draft.financialStatus?.trim().toLowerCase() !== 'refunded';
    await point(tx, org, kind, order.id, null, shipmentId, null, null, year, cancelled ? 'Storniert, keine Buchung.' : REASON[kind] ?? null);
  }
  const points = await tx.selectFrom('open_point').select('kind').where('order_id', '=', order.id).execute();
  return { id: order.id, bookingIds, openPoints: points.map((p) => p.kind), counted };
}

async function productPack(tx: Db, org: string, sku: string, on: string): Promise<string | 'tie' | null> {
  const packs = await tx.selectFrom('pack').select(['id', 'valid_from'])
    .where('organization_id', '=', org)
    .where('sku', '=', sku)
    .where('kind', '=', 'product')
    .where('valid_from', '<=', on)
    .orderBy('valid_from', 'desc')
    .execute();
  if (!packs.length) return null;
  const top = packs.filter((p) => p.valid_from === packs[0]!.valid_from);
  return top.length > 1 ? 'tie' : top[0]!.id;
}

async function bookPack(tx: Db, actor: Actor, input: {
  packId: string; on: string; year: number; quantity: number; sourceKind: 'order_line' | 'shipment';
  shipmentId: string | null; orderLineId: string | null; importId: string | null; orderId: string; systemId?: string | null;
}): Promise<string[]> {
  const components = await tx.selectFrom('pack_component').select(['id', 'material_code', 'milligrams', 'source'])
    .where('organization_id', '=', actor.organizationId)
    .where('pack_id', '=', input.packId)
    .where('superseded_at', 'is', null)
    .where('valid_from', '<=', input.on)
    .execute();
  const ids: string[] = [];
  for (const component of components) {
    if (component.source === 'none' || component.milligrams === null || component.milligrams === 0) {
      await point(tx, actor.organizationId, 'missing_weight', input.orderId, input.orderLineId, input.shipmentId, component.id, component.material_code, input.year, REASON.missing_weight!);
      continue;
    }
    if (!codeForYear(input.year, component.material_code)) {
      await point(tx, actor.organizationId, 'code', input.orderId, input.orderLineId, input.shipmentId, component.id, component.material_code, input.year, REASON.code!);
      continue;
    }
    const milligrams = component.milligrams * input.quantity;
    const row = await writeBooking(tx, actor, {
      year: input.year,
      systemId: input.systemId ?? null,
      materialCode: component.material_code,
      milligrams,
      sourceKind: input.sourceKind,
      orderLineId: input.orderLineId,
      shipmentId: input.shipmentId,
      packComponentId: component.id,
      importId: input.importId,
    });
    ids.push(row.id);
  }
  if (!components.length) {
    await point(tx, actor.organizationId, 'missing_weight', input.orderId, input.orderLineId, input.shipmentId, null, null, input.year, REASON.missing_weight!);
  }
  return ids;
}

const BLOCKS_EXPORT = new Set<OpenPointKind>(['second_system', 'code']);

async function point(tx: Db, org: string, kind: OpenPointKind, orderId: string, lineId: string | null, shipmentId: string | null, componentId: string | null, material: string | null, year: number | null, reason: string | null) {
  await tx.insertInto('open_point').values({
    organization_id: org,
    kind,
    blocks_export: BLOCKS_EXPORT.has(kind),
    reason,
    year,
    order_id: orderId,
    order_line_id: lineId,
    shipment_id: shipmentId,
    pack_component_id: componentId,
    material_code: material,
  }).execute();
}
