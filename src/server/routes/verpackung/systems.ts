import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Selectable } from 'kysely';
import { z } from 'zod';
import { assertIfMatch, setETag, versionOf } from '../../http/concurrency.ts';
import { audit, diffOf } from '../../audit.ts';
import { requireActor } from '../../auth/session.ts';
import type { Database } from '../../db.ts';
import { notFound, Problem } from '../../http/problem.ts';
import { requirePermission } from '../../policy.ts';
import { blankText, packagingSystem, packagingSystemInput, packagingSystemPatch, systemList } from '../../../shared/verpackung/packs.ts';
import { assertOperatorId, knownOperator, OPERATOR_GUIDE } from '../../verpackung/operators.ts';

const tags = ['packaging'];
const idParam = z.object({ id: z.uuid() });

function toSystem(row: Selectable<Database['packaging_system']>) {
  return {
    id: row.id,
    version: versionOf(row.updated_at as Date),
    operatorId: row.operator_id,
    registrationNumber: row.registration_number,
    validFrom: row.valid_from,
    validTo: row.valid_to,
    knownFromGuide: knownOperator(row.operator_id),
  };
}

function assertPeriod(from: string, to: string | null) {
  if (to && to < from) throw new Problem(422, 'period', 'Das Ende liegt vor dem Anfang.');
}

/** Systems the person recorded. The guide list is help, and the id field is never filled in for them. */
export const systemRoutes: FastifyPluginAsyncZod = async (app) => {
  const { db } = app;

  app.get('/packaging/systems', { schema: { tags, summary: 'Systeme lesen', response: { 200: systemList } } }, async (req) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'read');
    const rows = await db.selectFrom('packaging_system').selectAll().where('organization_id', '=', actor.organizationId).orderBy('valid_from').orderBy('operator_id').execute();
    return { items: rows.map(toSystem), guide: OPERATOR_GUIDE };
  });

  app.post('/packaging/systems', { schema: { tags, summary: 'System eintragen', body: packagingSystemInput, response: { 201: packagingSystem } } }, async (req, reply) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'write');
    const body = req.body;
    assertOperatorId(body.operatorId);
    const validTo = body.validTo ?? null;
    assertPeriod(body.validFrom, validTo);
    const registrationNumber = blankText(body.registrationNumber) ?? null;
    const row = await db.transaction().execute(async (tx) => {
      const taken = await tx.selectFrom('packaging_system').select('id').where('organization_id', '=', actor.organizationId).where('operator_id', '=', body.operatorId).executeTakeFirst();
      if (taken) throw new Problem(409, 'system-exists', 'Dieses System ist schon eingetragen.');
      const created = await tx.insertInto('packaging_system').values({
        organization_id: actor.organizationId,
        operator_id: body.operatorId,
        registration_number: registrationNumber,
        valid_from: body.validFrom,
        valid_to: validTo,
      }).returningAll().executeTakeFirstOrThrow();
      await audit(tx, actor.organizationId, actor, {
        action: 'system.recorded',
        entityType: 'system',
        entityId: created.id,
        diff: { operatorId: [null, body.operatorId], validFrom: [null, body.validFrom] },
      });
      return created;
    });
    reply.status(201);
    const system = toSystem(row);
    setETag(reply, system.version);
    return system;
  });

  app.patch('/packaging/systems/:id', { schema: { tags, summary: 'System ändern', params: idParam, body: packagingSystemPatch, response: { 200: packagingSystem } } }, async (req, reply) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'write');
    const body = req.body;
    if (body.operatorId !== undefined) assertOperatorId(body.operatorId);
    const row = await db.transaction().execute(async (tx) => {
      const before = await tx.selectFrom('packaging_system').selectAll().where('id', '=', req.params.id).where('organization_id', '=', actor.organizationId).forUpdate().executeTakeFirst();
      if (!before) throw notFound('System');
      assertIfMatch(req, versionOf(before.updated_at as Date));
      const operatorId = body.operatorId ?? before.operator_id;
      if (operatorId !== before.operator_id) {
        const taken = await tx.selectFrom('packaging_system').select('id').where('organization_id', '=', actor.organizationId).where('operator_id', '=', operatorId).where('id', '!=', before.id).executeTakeFirst();
        if (taken) throw new Problem(409, 'system-exists', 'Dieses System ist schon eingetragen.');
      }
      const validFrom = body.validFrom ?? before.valid_from;
      const validTo = body.validTo === undefined ? before.valid_to : body.validTo;
      assertPeriod(validFrom, validTo);
      const values = {
        operator_id: operatorId,
        registration_number: body.registrationNumber === undefined ? before.registration_number : (blankText(body.registrationNumber) ?? null),
        valid_from: validFrom,
        valid_to: validTo,
      };
      const after = await tx.updateTable('packaging_system').set(values).where('id', '=', before.id).returningAll().executeTakeFirstOrThrow();
      await audit(tx, actor.organizationId, actor, {
        action: 'system.recorded',
        entityType: 'system',
        entityId: after.id,
        diff: diffOf(before as unknown as Record<string, unknown>, values as Record<string, unknown>),
      });
      return after;
    });
    const system = toSystem(row);
    setETag(reply, system.version);
    return system;
  });
};
