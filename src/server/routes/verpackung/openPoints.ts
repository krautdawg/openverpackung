import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { decideBody, openPointDto, openPointList, openPointQuery } from '../../../shared/verpackung/ledger.ts';
import { requireActor } from '../../auth/session.ts';
import { requirePermission } from '../../policy.ts';
import { decideOpenPoint, listOpenPoints } from '../../verpackung/openPoints.ts';

const tags = ['packaging'];

/** Open points. A decision happens only on the decide route, and that route calls writeBooking when it books. */
export const openPointRoutes: FastifyPluginAsyncZod = async (app) => {
  const { db } = app;

  app.get('/open-points', { schema: { tags, summary: 'Offene Punkte lesen', querystring: openPointQuery, response: { 200: openPointList } } }, async (req) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'read');
    return { items: await listOpenPoints(db, actor.organizationId, req.query) };
  });

  app.post('/open-points/:id/decide', { schema: { tags, summary: 'Offenen Punkt mit Grund entscheiden', params: z.object({ id: z.uuid() }), body: decideBody, response: { 200: openPointDto } } }, async (req) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'write');
    return decideOpenPoint(db, actor, req.params.id, req.body);
  });
};
