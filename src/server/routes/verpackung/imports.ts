import { createHash } from 'node:crypto';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import type { UiLang } from '../../../shared/lang.ts';
import { importBody, importCommit, importPreview, importUndo, yearsDiffer, type PreviewOrder } from '../../../shared/verpackung/orders.ts';
import { audit } from '../../audit.ts';
import { requireActor } from '../../auth/session.ts';
import { assertCanAdd } from '../../limits.ts';
import { orders as catalog } from '../../lang/catalog/verpackung/orders.ts';
import { Problem } from '../../http/problem.ts';
import { requirePermission } from '../../policy.ts';
import type { Db } from '../../db.ts';
import { applyOrder, blockingKinds } from '../../verpackung/import/apply.ts';
import { rememberedMapping } from '../../verpackung/import/memory.ts';
import { cleanedPayload, draftOrders, readRows, resolveMapping, tableFromBytes, tableFromText, type CleanedRow } from '../../verpackung/import/parse.ts';

const tags = ['packaging'];
const idParam = z.object({ id: z.uuid() });

function t(lang: UiLang, key: keyof typeof catalog.de, vars?: Record<string, string | number>) {
  const text = (lang === 'en' ? catalog.en[key] : undefined) ?? catalog.de[key];
  return vars ? text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m)) : text;
}

/** Preview, commit and undo of an order file. Personal columns are gone before the first insert. */
export const importRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post('/imports', { schema: { tags, summary: 'Auftragsliste einlesen', body: importBody, response: { 201: importPreview } } }, async (req, reply) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'write');
    const body = req.body;
    if (!body.text && !body.bytesBase64) throw new Problem(422, 'unreadable-file', t(req.uiLang, 'verpackung.import.unreadable'));
    let table: { headers: string[]; rows: string[][] };
    let bytes: Buffer;
    try {
      bytes = body.bytesBase64 ? Buffer.from(body.bytesBase64, 'base64') : Buffer.from(body.text ?? '', 'utf8');
      table = body.bytesBase64 ? await tableFromBytes(bytes, body.fileName) : tableFromText(body.text ?? '');
    } catch {
      throw new Problem(422, 'unreadable-file', t(req.uiLang, 'verpackung.import.unreadable'));
    }
    if (!table.headers.length) throw new Problem(422, 'unreadable-file', t(req.uiLang, 'verpackung.import.empty'));
    const remembered = await rememberedMapping(app.db, actor.organizationId);
    const resolved = resolveMapping(table.headers, body.mapping, remembered);
    const cleaned = readRows(table.headers, table.rows, resolved.mapping);
    const drafts = draftOrders(cleaned);
    const hash = createHash('sha256').update(bytes).digest('hex');
    const profile = await app.db.selectFrom('packaging_profile').select('default_shipping_pack_id').where('organization_id', '=', actor.organizationId).executeTakeFirst();
    const shippingPackSet = !!profile?.default_shipping_pack_id;
    const id = await app.db.transaction().execute(async (tx) => {
      const row = await tx.insertInto('order_import').values({
        organization_id: actor.organizationId,
        file_name: body.fileName,
        content_hash: hash,
        row_count: cleaned.length,
      }).returning('id').executeTakeFirstOrThrow();
      if (cleaned.length) {
        await tx.insertInto('import_row').values(cleaned.map((line) => ({
          organization_id: actor.organizationId,
          import_id: row.id,
          row_number: line.rowNumber,
          cleaned: JSON.stringify(cleanedPayload(line)),
          error: line.error,
        }))).execute();
      }
      await audit(tx, actor.organizationId, actor, {
        action: 'order.imported',
        entityType: 'order_import',
        entityId: row.id,
        diff: { stage: 'preview', columnMap: resolved.mapping, rowCount: cleaned.length },
      });
      return row.id;
    });
    const known = await knownNumbers(app.db, actor.organizationId, drafts.map((d) => d.externalNumber));
    reply.status(201);
    return {
      id,
      fileName: body.fileName,
      rowCount: cleaned.length,
      mapping: resolved.mapping,
      unmapped: resolved.unmapped,
      dropped: resolved.dropped,
      warnings: drafts.filter((d) => known.has(d.externalNumber)).map((d) => ({ externalNumber: d.externalNumber, code: 'known-order' as const })),
      errors: cleaned.filter((line) => line.error).map((line) => ({ rowNumber: line.rowNumber, code: line.error! })),
      orders: drafts.map((d) => previewOf(d, known, shippingPackSet)),
      shippingPackSet,
    };
  });

  app.post('/imports/:id/commit', { schema: { tags, summary: 'Einlesen übernehmen', params: idParam, response: { 200: importCommit } } }, async (req) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'write');
    return app.db.transaction().execute(async (tx) => {
      const found = await tx.selectFrom('order_import').selectAll().where('id', '=', req.params.id).where('organization_id', '=', actor.organizationId).forUpdate().executeTakeFirst();
      if (!found) throw new Problem(404, 'not-found', t(req.uiLang, 'verpackung.import.missing'));
      if (found.undone_at) throw new Problem(409, 'import-undone', t(req.uiLang, 'verpackung.import.undone'));
      const existing = await tx.selectFrom('shop_order').select('id').where('import_id', '=', found.id).execute();
      if (existing.length) {
        const bookings = await tx.selectFrom('booking').select('id').where('import_id', '=', found.id).execute();
        const points = await tx.selectFrom('open_point').innerJoin('shop_order', 'shop_order.id', 'open_point.order_id').select('open_point.id').where('shop_order.import_id', '=', found.id).execute();
        return { id: found.id, committed: existing.length, skipped: [], bookings: bookings.length, openPoints: points.length };
      }
      const stored = await tx.selectFrom('import_row').select(['cleaned', 'error']).where('import_id', '=', found.id).orderBy('row_number').execute();
      const drafts = draftOrders(stored.filter((row) => !row.error).map((row) => fromCleaned(row.cleaned)));
      const known = await knownNumbers(tx, actor.organizationId, drafts.map((d) => d.externalNumber));
      let bookings = 0;
      let openPoints = 0;
      const skipped: string[] = [];
      for (const draft of drafts) {
        if (known.has(draft.externalNumber)) {
          skipped.push(draft.externalNumber);
          continue;
        }
        await assertCanAdd(tx, actor.organizationId, 'order');
        const applied = await applyOrder(tx, actor, {
          externalNumber: draft.externalNumber,
          orderedOn: draft.orderedOn,
          shippedOn: draft.shippedOn,
          destinationCountry: draft.destinationCountry,
          financialStatus: draft.financialStatus,
          fulfillmentStatus: draft.fulfillmentStatus,
          yearUnclear: draft.yearUnclear,
          importId: found.id,
          lines: draft.lines,
        });
        bookings += applied.bookingIds.length;
        openPoints += applied.openPoints.length;
      }
      const map = await rememberedMapping(tx, actor.organizationId);
      await audit(tx, actor.organizationId, actor, {
        action: 'order.imported',
        entityType: 'order_import',
        entityId: found.id,
        diff: { stage: 'commit', orders: drafts.length - skipped.length, bookings, columnMap: map },
      });
      return { id: found.id, committed: drafts.length - skipped.length, skipped, bookings, openPoints };
    });
  });

  app.post('/imports/:id/undo', { schema: { tags, summary: 'Einlesen zurücknehmen', params: idParam, response: { 200: importUndo } } }, async (req) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'write');
    await app.db.transaction().execute(async (tx) => {
      const found = await tx.selectFrom('order_import').selectAll().where('id', '=', req.params.id).where('organization_id', '=', actor.organizationId).forUpdate().executeTakeFirst();
      if (!found) throw new Problem(404, 'not-found', t(req.uiLang, 'verpackung.import.missing'));
      if (found.undone_at) throw new Problem(409, 'import-undone', t(req.uiLang, 'verpackung.import.undone'));
      const issued = await tx.selectFrom('booking')
        .innerJoin('report_booking', 'report_booking.booking_id', 'booking.id')
        .innerJoin('report', 'report.id', 'report_booking.report_id')
        .select(['report.year', 'report.type_code'])
        .where('booking.import_id', '=', found.id)
        .where('report.status', '=', 'exported')
        .executeTakeFirst();
      if (issued) {
        const report = `${issued.year} ${issued.type_code}`;
        throw new Problem(409, 'import-exported', t(req.uiLang, 'verpackung.import.undoExported'), t(req.uiLang, 'verpackung.import.undoExportedDetail', { report }), { report });
      }
      const bookingIds = (await tx.selectFrom('booking').select('id').where('import_id', '=', found.id).execute()).map((b) => b.id);
      if (bookingIds.length) await tx.deleteFrom('report_booking').where('booking_id', 'in', bookingIds).execute();
      await tx.deleteFrom('booking').where('import_id', '=', found.id).execute();
      const orderIds = (await tx.selectFrom('shop_order').select('id').where('import_id', '=', found.id).execute()).map((o) => o.id);
      if (orderIds.length) {
        await tx.deleteFrom('open_point').where('order_id', 'in', orderIds).execute();
        await tx.deleteFrom('order_line').where('order_id', 'in', orderIds).execute();
        await tx.deleteFrom('shipment').where('order_id', 'in', orderIds).execute();
        await tx.deleteFrom('shop_order').where('id', 'in', orderIds).execute();
      }
      await tx.updateTable('order_import').set({ undone_at: new Date() }).where('id', '=', found.id).execute();
      await audit(tx, actor.organizationId, actor, { action: 'order.imported', entityType: 'order_import', entityId: found.id, diff: { stage: 'undo' } });
    });
    return { id: req.params.id, undone: true as const };
  });
};

function previewOf(draft: ReturnType<typeof draftOrders>[number], known: Set<string>, shippingPackSet: boolean): PreviewOrder {
  const openPoints = blockingKinds({ ...draft, yearUnclear: draft.yearUnclear || yearsDiffer(draft.orderedOn, draft.shippedOn) });
  if (!openPoints.length && draft.lines.some((line) => line.requiresShipping) && !shippingPackSet) openPoints.push('missing_weight');
  return {
    externalNumber: draft.externalNumber,
    orderedOn: draft.orderedOn,
    shippedOn: draft.shippedOn,
    destinationCountry: draft.destinationCountry,
    financialStatus: draft.financialStatus,
    fulfillmentStatus: draft.fulfillmentStatus,
    lines: draft.lines.map((line) => ({ sku: line.sku, quantity: line.quantity, requiresShipping: line.requiresShipping })),
    counted: openPoints.length === 0 && draft.lines.some((line) => line.requiresShipping),
    duplicate: known.has(draft.externalNumber),
    openPoints,
  };
}

async function knownNumbers(db: Db, organizationId: string, numbers: string[]) {
  if (!numbers.length) return new Set<string>();
  const rows = await db.selectFrom('shop_order').select('external_number').where('organization_id', '=', organizationId).where('external_number', 'in', numbers).execute();
  return new Set(rows.map((row) => row.external_number).filter((n): n is string => !!n));
}

function fromCleaned(value: unknown): CleanedRow {
  const parsed = typeof value === 'string' ? JSON.parse(value) as unknown : value;
  const row = (parsed && typeof parsed === 'object' ? parsed : {}) as Partial<CleanedRow>;
  return {
    rowNumber: 0,
    externalNumber: row.externalNumber ?? null,
    orderedOn: row.orderedOn ?? null,
    shippedOn: row.shippedOn ?? null,
    financialStatus: row.financialStatus ?? null,
    fulfillmentStatus: row.fulfillmentStatus ?? null,
    destinationCountry: row.destinationCountry ?? null,
    sku: row.sku ?? null,
    quantity: row.quantity ?? null,
    requiresShipping: row.requiresShipping ?? null,
    error: null,
    yearUnclear: !!row.yearUnclear,
  };
}

