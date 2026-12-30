import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { bookingCreate, bookingResult, readingsOf, yearLedger, yearQuery } from '../../../shared/verpackung/ledger.ts';
import { requireActor } from '../../auth/session.ts';
import { notFound, Problem } from '../../http/problem.ts';
import { requirePermission } from '../../policy.ts';
import { writeBooking } from '../../verpackung/book.ts';
import { ensureMismatches, filesBlocked, loadYear, saveTypedQuantity, storedText } from '../../verpackung/openPoints.ts';

const tags = ['packaging'];

/** Year ledger. A piece calculation inserts. A typed quantity that differs closes both files. */
export const bookingRoutes: FastifyPluginAsyncZod = async (app) => {
  const { db } = app;

  app.get('/bookings', { schema: { tags, summary: 'Gespeicherte Summe je Material lesen', querystring: yearQuery, response: { 200: yearLedger } } }, async (req) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'read');
    return loadYear(db, actor.organizationId, req.query.year, req.query.systemId);
  });

  app.post('/bookings', { schema: { tags, summary: 'Stückrechnung hinzufügen oder Vertragsmenge eintragen', body: bookingCreate, response: { 201: bookingResult } } }, async (req, reply) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'write');
    const body = req.body;
    if (body.kind === 'typed') {
      const saved = await saveTypedQuantity(db, actor, { year: body.year, systemId: body.systemId!, materialCode: body.materialCode!, massText: body.massText! });
      reply.status(201);
      return { kind: 'typed' as const, ...saved };
    }
    const component = await db.selectFrom('pack_component').selectAll().where('id', '=', body.packComponentId!).where('organization_id', '=', actor.organizationId).executeTakeFirst();
    if (!component) throw notFound('Bestandteil');
    if (component.milligrams == null || component.source === 'none') throw new Problem(422, 'missing-weight', 'Ohne Gewicht entsteht keine Buchung.');
    if (body.systemId) {
      const system = await db.selectFrom('packaging_system').select('id').where('id', '=', body.systemId).where('organization_id', '=', actor.organizationId).executeTakeFirst();
      if (!system) throw notFound('System');
    }
    const milligrams = component.milligrams * body.count!;
    if (!Number.isSafeInteger(milligrams) || milligrams === 0) throw new Problem(422, 'empty-booking', 'Eine Buchung braucht eine Menge ungleich null.');
    const created = await db.transaction().execute(async (tx) => {
      const row = await writeBooking(tx, actor, {
        year: body.year,
        systemId: body.systemId ?? null,
        materialCode: component.material_code,
        milligrams,
        sourceKind: 'piece',
        packComponentId: component.id,
        count: body.count!,
      });
      await ensureMismatches(tx, actor.organizationId, body.year);
      return row;
    });
    const sums = await db.selectFrom('booking').select(['material_code', 'milligrams']).where('organization_id', '=', actor.organizationId).where('year', '=', body.year)
      .$if(!!body.systemId, (qb) => qb.where('system_id', '=', body.systemId!))
      .$if(!body.systemId, (qb) => qb.where('system_id', 'is', null))
      .execute();
    reply.status(201);
    return {
      kind: 'piece' as const,
      id: created.id,
      files: readingsOf(await filesBlocked(db, actor.organizationId, { year: body.year, systemId: body.systemId ?? null })),
      differenceText: null,
      storedText: storedText(sums.map((row) => ({ materialCode: row.material_code, milligrams: row.milligrams })), component.material_code),
    };
  });
};
