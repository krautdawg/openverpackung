import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { REPORT_TYPE } from '../../../shared/verpackung/common.ts';
import { financialStatusHeldOut } from '../../../shared/verpackung/orders.ts';
import { materialLabel, reportEffect, type ReportDto, type ReportsPayload } from '../../../shared/verpackung/reports.ts';
import { audit } from '../../audit.ts';
import { requireActor } from '../../auth/session.ts';
import type { Db, ReportTypeCode } from '../../db.ts';
import { notFound, Problem } from '../../http/problem.ts';
import { requirePermission, requirePerson, requireStepUp, type Actor } from '../../policy.ts';
import { assertCodeForYear, refuseReportType } from '../../verpackung/codes.ts';
import { filesBlocked } from '../../verpackung/openPoints.ts';
import { registrationDisagrees } from '../../verpackung/operators.ts';
import { renderSheet } from '../../verpackung/sheet.ts';
import { storedSum } from '../../verpackung/sum.ts';
import { writeXml } from '../../verpackung/xml.ts';

const tags = ['reports'];
const idParam = z.object({ id: z.uuid() });

const lineSchema = z.object({
  materialCode: z.string(),
  massText: z.string(),
  milligramsRaw: z.number(),
  milligramsRounded: z.number(),
});

const reportSchema = z.object({
  id: z.uuid(),
  year: z.number(),
  typeCode: z.enum(REPORT_TYPE),
  effect: z.enum(['replaces', 'adds']),
  periodFrom: z.string(),
  periodTo: z.string(),
  systemId: z.uuid(),
  operatorId: z.string(),
  registrationNumber: z.string().nullable(),
  status: z.enum(['draft', 'exported']),
  exportedAt: z.string().nullable(),
  confirmedAt: z.string().nullable(),
  lines: z.array(lineSchema),
  filesSame: z.boolean(),
});

const payloadSchema = z.object({
  reports: z.array(reportSchema),
  systems: z.array(z.object({ id: z.uuid(), operatorId: z.string(), registrationNumber: z.string().nullable() })),
  previousYearMassMg: z.number().nullable(),
});

function whole(value: number | string | bigint): number {
  const n = typeof value === 'bigint' ? Number(value) : typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(n)) throw new Problem(422, 'bad-mass', 'Eine Buchung hat keine ganze Milligrammzahl.');
  return n;
}

function dayOf(value: string | Date | null | undefined): string {
  if (!value) return '';
  if (value instanceof Date) {
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${value.getFullYear()}-${m}-${d}`;
  }
  return String(value).slice(0, 10);
}

function parseDay(value: string, field: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Problem(422, 'bad-period', 'Der Zeitraum braucht ein Datum.', field);
  }
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d!));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m! - 1 || dt.getUTCDate() !== d) {
    throw new Problem(422, 'bad-period', 'Der Zeitraum braucht ein Datum.', field);
  }
  return value;
}

/** Both files use the ledger flag. A true result writes neither the sheet nor the XML. */
async function filesClosed(db: Db, organizationId: string, year: number, systemId: string): Promise<boolean> {
  return filesBlocked(db, organizationId, { year, systemId });
}

function filesClosedProblem(): never {
  throw new Problem(409, 'files-closed', 'Beide Dateien bleiben zu.', 'Systembogen und LUCID-Datei nutzen dieselbe Sperre. Es wird keine von beiden geschrieben.');
}

/** Profile and system numbers, as typed. One number is not a disagreement. */
async function registrationClosed(db: Db, organizationId: string): Promise<boolean> {
  const profile = await db.selectFrom('packaging_profile').select('lucid_registration_number').where('organization_id', '=', organizationId).executeTakeFirst();
  const systems = await db.selectFrom('packaging_system').select('registration_number').where('organization_id', '=', organizationId).execute();
  return registrationDisagrees(profile?.lucid_registration_number ?? null, systems.map((row) => row.registration_number));
}

function registrationProblem(): never {
  throw new Problem(409, 'registration-disagreement', 'Die Registrierungsnummern stimmen nicht überein.', 'Profil und Systeme tragen verschiedene Nummern. Beide Dateien bleiben zu. Das ist kein Abgleich mit einem Register.');
}

/** A second system that overlaps the year, plus a booking of that year with no system, closes both files. */
async function secondSystemUnassigned(db: Db, organizationId: string, year: number): Promise<boolean> {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const systems = await db.selectFrom('packaging_system').select(['valid_from', 'valid_to']).where('organization_id', '=', organizationId).execute();
  const inYear = systems.filter((row) => dayOf(row.valid_from) <= to && (!row.valid_to || dayOf(row.valid_to) >= from));
  if (inYear.length < 2) return false;
  const loose = await db.selectFrom('booking').select('id').where('organization_id', '=', organizationId).where('year', '=', year).where('system_id', 'is', null).executeTakeFirst();
  return !!loose;
}

function secondSystemProblem(): never {
  throw new Problem(409, 'second-system', 'Es gibt ein zweites System, und nicht jede Buchung ist einem System zugeordnet.', 'Ordnen Sie jede Buchung zu. Beide Dateien bleiben zu.');
}

function kilos(text: string): number | null {
  const m = /^(-?)(\d+),(\d{3})$/.exec(text);
  if (!m) return null;
  const n = Number(`${m[1]}${m[2]}.${m[3]}`);
  return Number.isFinite(n) ? n : null;
}

function formatKg(n: number): string {
  return (n < 0 ? '-' : '') + Math.abs(n).toFixed(3).replace('.', ',');
}

interface Loaded {
  report: {
    id: string;
    year: number;
    type_code: ReportTypeCode;
    period_from: string | Date;
    period_to: string | Date;
    system_id: string;
    status: 'draft' | 'exported';
    exported_at: Date | null;
    confirmed_at: Date | null;
    operator_id: string;
    registration_number: string | null;
  };
  lines: { material_code: string; mass_text: string; milligrams_raw: number | string; milligrams_rounded: number | string }[];
  filesSame: boolean;
}

function toDto(row: Loaded): ReportDto {
  const effect = reportEffect(row.report.type_code);
  if (!effect) throw new Problem(422, 'unknown-report-type', 'Diesen Meldungstyp gibt es nicht.');
  return {
    id: row.report.id,
    year: row.report.year,
    typeCode: row.report.type_code,
    effect,
    periodFrom: dayOf(row.report.period_from),
    periodTo: dayOf(row.report.period_to),
    systemId: row.report.system_id,
    operatorId: row.report.operator_id,
    registrationNumber: row.report.registration_number,
    status: row.report.status,
    exportedAt: row.report.exported_at?.toISOString() ?? null,
    confirmedAt: row.report.confirmed_at?.toISOString() ?? null,
    lines: row.lines.map((line) => ({
      materialCode: line.material_code,
      massText: line.mass_text,
      milligramsRaw: whole(line.milligrams_raw),
      milligramsRounded: whole(line.milligrams_rounded),
    })),
    filesSame: row.filesSame,
  };
}

/** Drafts and issued reports. Files themselves are the byte routes, and only after a person confirmed. */
export const reportRoutes: FastifyPluginAsyncZod = async (app) => {
  const { db } = app;

  async function loadAll(actor: Actor): Promise<ReportsPayload> {
    const reports = await db.selectFrom('report')
      .innerJoin('packaging_system', 'packaging_system.id', 'report.system_id')
      .selectAll('report')
      .select(['packaging_system.operator_id', 'packaging_system.registration_number'])
      .where('report.organization_id', '=', actor.organizationId)
      .orderBy('report.created_at', 'desc')
      .execute();
    const ids = reports.map((r) => r.id);
    const lines = ids.length
      ? await db.selectFrom('report_line').select(['report_id', 'material_code', 'mass_text', 'milligrams_raw', 'milligrams_rounded']).where('report_id', 'in', ids).orderBy('material_code').execute()
      : [];
    const blobs = ids.length
      ? await db.selectFrom('report_blob').select(['report_id', 'kind']).where('report_id', 'in', ids).execute()
      : [];
    const systems = await db.selectFrom('packaging_system').select(['id', 'operator_id', 'registration_number']).where('organization_id', '=', actor.organizationId).orderBy('operator_id').execute();
    const profile = await db.selectFrom('packaging_profile').select('previous_year_mass_mg').where('organization_id', '=', actor.organizationId).executeTakeFirst();
    const byReport = new Map<string, Loaded['lines']>();
    for (const line of lines) {
      const list = byReport.get(line.report_id) ?? [];
      list.push(line);
      byReport.set(line.report_id, list);
    }
    const kinds = new Map<string, Set<string>>();
    for (const blob of blobs) {
      const set = kinds.get(blob.report_id) ?? new Set();
      set.add(blob.kind);
      kinds.set(blob.report_id, set);
    }
    return {
      reports: reports.map((report) => toDto({
        report,
        lines: byReport.get(report.id) ?? [],
        filesSame: report.status === 'exported' && kinds.get(report.id)?.has('xml') === true && kinds.get(report.id)?.has('sheet') === true,
      })),
      systems: systems.map((s) => ({ id: s.id, operatorId: s.operator_id, registrationNumber: s.registration_number })),
      previousYearMassMg: profile?.previous_year_mass_mg == null ? null : whole(profile.previous_year_mass_mg),
    };
  }

  async function one(actor: Actor, id: string): Promise<ReportDto> {
    const payload = await loadAll(actor);
    const found = payload.reports.find((r) => r.id === id);
    if (!found) throw notFound('Meldung');
    return found;
  }

  function mismatch(materialCode: string, typed: string, stored: string): never {
    const a = kilos(typed);
    const b = kilos(stored);
    const diff = a !== null && b !== null ? formatKg(Math.abs(a - b)) : null;
    const name = materialLabel(materialCode, 'de');
    const detail = diff
      ? `Unklar: ${diff} kg ${name}. Getippt ${typed} kg, das Buch trägt ${stored} kg. Keine der beiden Dateien wird geschrieben, bis die Differenz entschieden ist.`
      : `Getippt ${typed}, das Buch trägt ${stored}. Keine der beiden Dateien wird geschrieben.`;
    throw new Problem(409, 'quantity-mismatch', 'Die getippte Menge weicht von der gespeicherten Summe ab.', detail);
  }

  app.get('/reports', { schema: { tags, summary: 'Meldungen lesen', response: { 200: payloadSchema } } }, async (req) => {
    const actor = requireActor(req);
    requirePermission(actor, 'reports', 'read');
    return loadAll(actor);
  });

  app.post('/reports', {
    schema: {
      tags,
      summary: 'Meldung als Entwurf anlegen. Die Dateien entstehen erst nach Bestätigung im Browser.',
      body: z.object({
        typeCode: z.string(),
        periodFrom: z.string(),
        periodTo: z.string(),
        systemId: z.uuid(),
      }),
      response: { 201: reportSchema },
    },
  }, async (req, reply) => {
    const actor = requireActor(req);
    requirePermission(actor, 'reports', 'write');
    refuseReportType(req.body.typeCode);
    const typeCode = req.body.typeCode as ReportTypeCode;
    const periodFrom = parseDay(req.body.periodFrom, 'periodFrom');
    const periodTo = parseDay(req.body.periodTo, 'periodTo');
    if (periodFrom > periodTo) throw new Problem(422, 'bad-period', 'Der Zeitraum endet vor seinem Anfang.');
    if (periodFrom.slice(0, 4) !== periodTo.slice(0, 4)) throw new Problem(422, 'year-split', 'Der Zeitraum bleibt in einem Kalenderjahr.');
    const year = Number(periodFrom.slice(0, 4));
    const effect = reportEffect(typeCode);
    if (!effect) throw new Problem(422, 'unknown-report-type', 'Diesen Meldungstyp gibt es nicht.');

    const id = await db.transaction().execute(async (tx) => {
      const system = await tx.selectFrom('packaging_system').select(['id', 'operator_id', 'registration_number']).where('id', '=', req.body.systemId).where('organization_id', '=', actor.organizationId).executeTakeFirst();
      if (!system) throw notFound('System');
      const openSecond = await tx.selectFrom('open_point').select('id').where('organization_id', '=', actor.organizationId).where('kind', '=', 'second_system').where('status', '=', 'open').executeTakeFirst();
      const bookings = await tx.selectFrom('booking').selectAll().where('organization_id', '=', actor.organizationId).where('year', '=', year).execute();
      const blocked = await filesClosed(tx, actor.organizationId, year, system.id);
      if (await registrationClosed(tx, actor.organizationId)) registrationProblem();
      if (openSecond || await secondSystemUnassigned(tx, actor.organizationId, year)) secondSystemProblem();
      if (typeCode === 'HNM1') {
        const prior = await tx.selectFrom('report').select('id')
          .where('organization_id', '=', actor.organizationId)
          .where('system_id', '=', system.id)
          .where('status', '=', 'exported')
          .where('type_code', 'in', ['HPM1', 'HJM1', 'HAM1'])
          .where('period_from', '=', periodFrom)
          .where('period_to', '=', periodTo)
          .executeTakeFirst();
        if (!prior) {
          throw new Problem(409, 'nothing-to-add', 'Ein Nachtrag addiert zu einer ausgegebenen Vollmeldung.', 'Für diesen Zeitraum liegt keine vor. HNM1 wird nicht in eine Ersatzmeldung umgedeutet.');
        }
      }

      const systemIds = await tx.selectFrom('packaging_system').select('id').where('organization_id', '=', actor.organizationId).execute();
      const included = await eligible(tx, actor, bookings, {
        year,
        periodFrom,
        periodTo,
        systemId: system.id,
        singleSystem: systemIds.length === 1,
        supplement: typeCode === 'HNM1',
      });
      for (const row of included) assertCodeForYear(year, row.materialCode);
      const sums = storedSum(included.map((row) => ({ materialCode: row.materialCode, milligrams: row.milligrams })));
      const typed = await tx.selectFrom('typed_quantity').selectAll().where('organization_id', '=', actor.organizationId).where('system_id', '=', system.id).where('year', '=', year).execute();
      for (const row of typed) {
        const stored = sums.find((s) => s.materialCode === row.material_code)?.massText ?? '0,000';
        if (row.mass_text !== stored) mismatch(row.material_code, row.mass_text, stored);
      }
      if (blocked) filesClosedProblem();
      if (sums.length === 0) {
        throw new Problem(409, typeCode === 'HNM1' ? 'nothing-to-add' : 'empty-report', typeCode === 'HNM1' ? 'Ein Nachtrag hat nichts, das er addieren könnte.' : 'Es gibt keine Menge, die in die Datei gehört.', 'Eine Nullzeile wird nicht geschrieben.');
      }

      const created = await tx.insertInto('report').values({
        organization_id: actor.organizationId,
        year,
        type_code: typeCode,
        period_from: periodFrom,
        period_to: periodTo,
        system_id: system.id,
        status: 'draft',
      }).returning('id').executeTakeFirstOrThrow();
      for (const line of sums) {
        await tx.insertInto('report_line').values({
          organization_id: actor.organizationId,
          report_id: created.id,
          material_code: line.materialCode,
          milligrams_raw: line.milligramsRaw,
          milligrams_rounded: line.milligrams,
          mass_text: line.massText,
        }).execute();
      }
      for (const row of included) {
        await tx.insertInto('report_booking').values({ organization_id: actor.organizationId, report_id: created.id, booking_id: row.id }).execute();
      }
      return created.id;
    });

    reply.status(201);
    return one(actor, id);
  });

  app.post('/reports/:id/confirm', {
    schema: {
      tags,
      summary: 'Meldung von einer Person im Browser bestätigen und die beiden Dateien schreiben',
      params: idParam,
      body: z.object({ effect: z.enum(['replaces', 'adds']).optional() }).optional(),
      response: { 200: reportSchema },
    },
  }, async (req) => {
    const actor = requireActor(req);
    requirePermission(actor, 'reports', 'write');
    requirePerson(actor);
    requireStepUp(actor);
    await db.transaction().execute(async (tx) => {
      const row = await tx.selectFrom('report')
        .innerJoin('packaging_system', 'packaging_system.id', 'report.system_id')
        .selectAll('report')
        .select(['packaging_system.operator_id', 'packaging_system.registration_number'])
        .where('report.id', '=', req.params.id)
        .where('report.organization_id', '=', actor.organizationId)
        .forUpdate()
        .executeTakeFirst();
      if (!row) throw notFound('Meldung');
      if (row.status === 'exported') return;
      if (await filesClosed(tx, actor.organizationId, row.year, row.system_id)) filesClosedProblem();
      if (await registrationClosed(tx, actor.organizationId)) registrationProblem();
      if (await secondSystemUnassigned(tx, actor.organizationId, row.year)) secondSystemProblem();
      const effect = reportEffect(row.type_code);
      if (req.body?.effect !== effect) {
        const detail = effect === 'adds'
          ? 'HNM1 addiert und darf negativ sein. Die Datei entsteht erst nach ausdrücklicher Wahl. Eine Ersatzmeldung ist das nicht.'
          : 'HPM1, HJM1 und HAM1 ersetzen im offenen Fenster eine vorhandene Meldung. HAM1 enthält die bestätigten Summen und nicht das Negative einer früheren Datei.';
        throw new Problem(409, 'acknowledge-required', 'Die Datei wird erst nach ausdrücklicher Wahl geschrieben.', detail);
      }
      const lines = await tx.selectFrom('report_line').select(['material_code', 'mass_text']).where('report_id', '=', row.id).orderBy('material_code').execute();
      const typed = await tx.selectFrom('typed_quantity').selectAll().where('organization_id', '=', actor.organizationId).where('system_id', '=', row.system_id).where('year', '=', row.year).execute();
      for (const typedRow of typed) {
        const stored = lines.find((line) => line.material_code === typedRow.material_code)?.mass_text ?? '0,000';
        if (typedRow.mass_text !== stored) mismatch(typedRow.material_code, typedRow.mass_text, stored);
      }
      const periodFrom = dayOf(row.period_from);
      const periodTo = dayOf(row.period_to);
      const xml = writeXml({
        typeCode: row.type_code,
        periodFrom,
        periodTo,
        operatorId: row.operator_id,
        lines: lines.map((line) => ({ materialCode: line.material_code, massText: line.mass_text })),
      });
      const sheet = await renderSheet({
        periodFrom,
        periodTo,
        operatorId: row.operator_id,
        registrationNumber: row.registration_number,
        typeCode: row.type_code,
        lines: lines.map((line) => ({ materialCode: line.material_code, massText: line.mass_text })),
      });
      const now = new Date();
      await tx.insertInto('report_blob').values([
        { organization_id: actor.organizationId, report_id: row.id, kind: 'xml', body: xml },
        { organization_id: actor.organizationId, report_id: row.id, kind: 'sheet', body: sheet },
      ]).execute();
      await tx.updateTable('report').set({ status: 'exported', exported_at: now, confirmed_at: now, confirmed_by: actor.userId }).where('id', '=', row.id).where('status', '=', 'draft').execute();
      await audit(tx, actor.organizationId, actor, {
        action: 'report.exported',
        entityType: 'report',
        entityId: row.id,
        diff: { typeCode: row.type_code, year: row.year, periodFrom, periodTo, lines: lines.map((line) => ({ materialCode: line.material_code, massText: line.mass_text })) },
      });
    });
    return one(actor, req.params.id);
  });

  app.get('/reports/:id/sheet', { schema: { tags, summary: 'Systembogen der ausgegebenen Meldung', params: idParam } }, async (req, reply) => {
    const bytes = await bytesOf(db, requireActor(req), req.params.id, 'sheet');
    return reply.header('content-type', 'application/pdf').header('content-disposition', `attachment; filename="systembogen-${req.params.id.slice(0, 8)}.pdf"`).header('cache-control', 'private, no-store').send(bytes);
  });

  app.get('/reports/:id/xml', { schema: { tags, summary: 'LUCID-Datei der ausgegebenen Meldung. Die App lädt sie nicht hoch.', params: idParam } }, async (req, reply) => {
    const bytes = await bytesOf(db, requireActor(req), req.params.id, 'xml');
    return reply.header('content-type', 'application/xml; charset=utf-8').header('content-disposition', `attachment; filename="lucid-${req.params.id.slice(0, 8)}.xml"`).header('cache-control', 'private, no-store').send(bytes);
  });
};

async function bytesOf(db: Db, actor: Actor, id: string, kind: 'xml' | 'sheet'): Promise<Buffer> {
  requirePermission(actor, 'reports', 'read');
  const report = await db.selectFrom('report').select(['id', 'status']).where('id', '=', id).where('organization_id', '=', actor.organizationId).executeTakeFirst();
  if (!report) throw notFound('Meldung');
  if (report.status !== 'exported') {
    throw new Problem(403, 'not-confirmed', 'Die Datei gibt es erst, wenn eine Person sie im Browser bestätigt hat.', 'Vorher wird keine Datei angelegt. Die App lädt nichts hoch.');
  }
  const blob = await db.selectFrom('report_blob').select('body').where('report_id', '=', id).where('kind', '=', kind).executeTakeFirst();
  if (!blob) throw notFound('Datei');
  return Buffer.isBuffer(blob.body) ? blob.body : Buffer.from(blob.body);
}

interface BookingRow {
  id: string;
  system_id: string | null;
  material_code: string;
  milligrams: number | string;
  source_kind: string;
  order_line_id: string | null;
  shipment_id: string | null;
  pack_component_id: string;
}

interface Eligible {
  id: string;
  materialCode: string;
  milligrams: number;
}

/**
 * Bookings that may enter this draft. A missing weight, an undecided refund, a cancelled, canceled or voided payment,
 * a destination other than DE, or an open year conflict stays out of both files. A partial refund stays in.
 * A typed mismatch is refused by the caller, so no line is written.
 */
async function eligible(tx: Db, actor: Actor, bookings: BookingRow[], scope: { year: number; periodFrom: string; periodTo: string; systemId: string; singleSystem: boolean; supplement: boolean }): Promise<Eligible[]> {
  const here = bookings.filter((b) => b.system_id === scope.systemId || (b.system_id === null && scope.singleSystem));
  const lineIds = here.map((b) => b.order_line_id).filter((id): id is string => !!id);
  const shipmentIds = here.map((b) => b.shipment_id).filter((id): id is string => !!id);
  const componentIds = [...new Set(here.map((b) => b.pack_component_id))];
  const lines = lineIds.length ? await tx.selectFrom('order_line').select(['id', 'order_id']).where('id', 'in', lineIds).execute() : [];
  const shipments = shipmentIds.length ? await tx.selectFrom('shipment').select(['id', 'order_id', 'shipped_on']).where('id', 'in', shipmentIds).execute() : [];
  const orderIds = [...new Set([...lines.map((l) => l.order_id), ...shipments.map((s) => s.order_id)])];
  const orders = orderIds.length
    ? await tx.selectFrom('shop_order').select(['id', 'destination_country', 'financial_status', 'ordered_on']).where('id', 'in', orderIds).execute()
    : [];
  const components = componentIds.length
    ? await tx.selectFrom('pack_component').select(['id', 'source', 'milligrams']).where('id', 'in', componentIds).execute()
    : [];
  const points = await tx.selectFrom('open_point').select(['kind', 'status', 'order_id', 'order_line_id', 'shipment_id']).where('organization_id', '=', actor.organizationId).where('kind', 'in', ['refund', 'year_unclear']).execute();
  let used = new Set<string>();
  if (scope.supplement) {
    const linked = await tx.selectFrom('report_booking')
      .innerJoin('report', 'report.id', 'report_booking.report_id')
      .select('report_booking.booking_id')
      .where('report.organization_id', '=', actor.organizationId)
      .where('report.system_id', '=', scope.systemId)
      .where('report.status', '=', 'exported')
      .where('report.period_from', '=', scope.periodFrom)
      .where('report.period_to', '=', scope.periodTo)
      .execute();
    used = new Set(linked.map((row) => row.booking_id));
  }
  const lineById = new Map(lines.map((l) => [l.id, l]));
  const shipmentById = new Map(shipments.map((s) => [s.id, s]));
  const orderById = new Map(orders.map((o) => [o.id, o]));
  const componentById = new Map(components.map((c) => [c.id, c]));
  const out: Eligible[] = [];
  for (const booking of here) {
    if (used.has(booking.id)) continue;
    const component = componentById.get(booking.pack_component_id);
    if (!component || component.source === 'none' || component.milligrams == null) continue;
    const line = booking.order_line_id ? lineById.get(booking.order_line_id) : undefined;
    const shipment = booking.shipment_id ? shipmentById.get(booking.shipment_id) : undefined;
    const orderId = line?.order_id ?? shipment?.order_id ?? null;
    const order = orderId ? orderById.get(orderId) : undefined;
    if (booking.source_kind !== 'piece') {
      if (!order || order.destination_country !== 'DE') continue;
      const on = dayOf(shipment?.shipped_on ?? order.ordered_on ?? '');
      if (!on || on < scope.periodFrom || on > scope.periodTo) continue;
    }
    const matches = (p: { order_id: string | null; order_line_id: string | null; shipment_id: string | null }) =>
      (p.order_line_id !== null && p.order_line_id === booking.order_line_id)
      || (p.shipment_id !== null && p.shipment_id === booking.shipment_id)
      || (p.order_id !== null && p.order_id === orderId);
    if (points.some((p) => p.kind === 'year_unclear' && p.status === 'open' && matches(p))) continue;
    const refundOpen = points.some((p) => p.kind === 'refund' && p.status === 'open' && matches(p));
    const refundDecided = points.some((p) => p.kind === 'refund' && p.status === 'decided' && matches(p));
    const heldOut = financialStatusHeldOut(order?.financial_status);
    if (refundOpen || (heldOut && !refundDecided)) continue;
    out.push({ id: booking.id, materialCode: booking.material_code, milligrams: whole(booking.milligrams) });
  }
  return out;
}
