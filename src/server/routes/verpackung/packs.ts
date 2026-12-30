import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { Selectable } from 'kysely';
import { z } from 'zod';
import { assertIfMatch, setETag, versionOf } from '../../http/concurrency.ts';
import { audit, diffOf } from '../../audit.ts';
import { requireActor } from '../../auth/session.ts';
import type { Database } from '../../db.ts';
import { notFound, Problem } from '../../http/problem.ts';
import { assertCanAdd } from '../../limits.ts';
import { requirePermission } from '../../policy.ts';
import { blankText, componentBookable, componentInput, packComponent, packDetail, packInput, packPatch, packSummary, yearOf } from '../../../shared/verpackung/packs.ts';
import { codeForYear } from '../../verpackung/codes.ts';

const tags = ['packaging'];
const idParam = z.object({ id: z.uuid() });

type PackRow = Selectable<Database['pack']>;
type ComponentRow = Selectable<Database['pack_component']>;

function toComponent(row: ComponentRow) {
  return {
    id: row.id,
    name: row.name,
    materialCode: row.material_code,
    milligrams: row.milligrams,
    source: row.source,
    validFrom: row.valid_from,
    supersededAt: row.superseded_at ? new Date(row.superseded_at).toISOString() : null,
    bookable: componentBookable(row),
  };
}

function toSummary(row: PackRow, components: ComponentRow[]) {
  const own = components.filter((component) => component.pack_id === row.id);
  const current = own.filter((component) => component.superseded_at === null);
  return {
    id: row.id,
    version: versionOf(row.updated_at as Date),
    name: row.name,
    kind: row.kind,
    sku: row.sku,
    validFrom: row.valid_from,
    componentCount: own.length,
    openCount: current.filter((component) => !componentBookable(component)).length,
  };
}

function toDetail(row: PackRow, components: ComponentRow[]) {
  return {
    ...toSummary(row, components),
    components: components.filter((component) => component.pack_id === row.id).map(toComponent),
  };
}

/** Names the code the year uses instead. Calls `codeForYear` and does not keep a second table. */
function assertMaterialCode(validFrom: string, materialCode: string) {
  const year = yearOf(validFrom);
  if (codeForYear(year, materialCode)) return;
  const instead = year >= 2027 && materialCode === '60000' ? '68000' : year >= 2019 && year <= 2026 && materialCode === '68000' ? '60000' : null;
  const detail = instead
    ? `Für ${year} gilt ${instead}, nicht ${materialCode}.`
    : year < 2019
      ? 'Jahre vor 2019 sind nicht Teil von Version 1.'
      : '60000 gilt bis 2026, 68000 ab 2027. 39000, 49000 und 79000 bleiben draußen.';
  throw new Problem(422, 'code-not-for-year', 'Dieser Materialcode gilt in diesem Jahr nicht.', detail);
}

/** Packs and their weights. A new weight is a new row. A row without source or weight is stored and cannot be booked. */
export const packRoutes: FastifyPluginAsyncZod = async (app) => {
  const { db } = app;

  async function componentsOf(organizationId: string, packId?: string) {
    let query = db.selectFrom('pack_component').selectAll().where('organization_id', '=', organizationId).orderBy('valid_from').orderBy('created_at');
    if (packId) query = query.where('pack_id', '=', packId);
    return query.execute();
  }

  app.get('/packs', { schema: { tags, summary: 'Packungen lesen', response: { 200: z.array(packSummary) } } }, async (req) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'read');
    const packs = await db.selectFrom('pack').selectAll().where('organization_id', '=', actor.organizationId).orderBy('name').limit(500).execute();
    const components = await componentsOf(actor.organizationId);
    return packs.map((pack) => toSummary(pack, components));
  });

  app.post('/packs', { schema: { tags, summary: 'Packung anlegen', body: packInput, response: { 201: packDetail } } }, async (req, reply) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'write');
    await assertCanAdd(db, actor.organizationId, 'pack');
    const body = req.body;
    const row = await db.transaction().execute(async (tx) => {
      const created = await tx.insertInto('pack').values({
        organization_id: actor.organizationId,
        name: body.name.trim(),
        kind: body.kind,
        sku: blankText(body.sku) ?? null,
        valid_from: body.validFrom,
      }).returningAll().executeTakeFirstOrThrow();
      await audit(tx, actor.organizationId, actor, {
        action: 'pack.created',
        entityType: 'pack',
        entityId: created.id,
        diff: { name: [null, created.name], kind: [null, created.kind] },
      });
      return created;
    });
    reply.status(201);
    const detail = toDetail(row, []);
    setETag(reply, detail.version);
    return detail;
  });

  app.get('/packs/:id', { schema: { tags, summary: 'Packung lesen', params: idParam, response: { 200: packDetail } } }, async (req, reply) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'read');
    const row = await db.selectFrom('pack').selectAll().where('id', '=', req.params.id).where('organization_id', '=', actor.organizationId).executeTakeFirst();
    if (!row) throw notFound('Packung');
    const detail = toDetail(row, await componentsOf(actor.organizationId, row.id));
    setETag(reply, detail.version);
    return detail;
  });

  app.patch('/packs/:id', { schema: { tags, summary: 'Packung ändern', params: idParam, body: packPatch, response: { 200: packDetail } } }, async (req, reply) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'write');
    const body = req.body;
    const row = await db.transaction().execute(async (tx) => {
      const before = await tx.selectFrom('pack').selectAll().where('id', '=', req.params.id).where('organization_id', '=', actor.organizationId).forUpdate().executeTakeFirst();
      if (!before) throw notFound('Packung');
      assertIfMatch(req, versionOf(before.updated_at as Date));
      const kind = body.kind ?? before.kind;
      if (kind !== 'shipping') {
        const profile = await tx.selectFrom('packaging_profile').select('default_shipping_pack_id').where('organization_id', '=', actor.organizationId).executeTakeFirst();
        if (profile?.default_shipping_pack_id === before.id) throw new Problem(409, 'default-shipping-pack', 'Diese Packung ist die Standard-Versandpackung. Wähl zuerst eine andere.');
      }
      const values = {
        name: body.name?.trim() ?? before.name,
        kind,
        sku: body.sku === undefined ? before.sku : (blankText(body.sku) ?? null),
        valid_from: body.validFrom ?? before.valid_from,
      };
      const after = await tx.updateTable('pack').set(values).where('id', '=', before.id).returningAll().executeTakeFirstOrThrow();
      await audit(tx, actor.organizationId, actor, {
        action: 'pack.created',
        entityType: 'pack',
        entityId: after.id,
        diff: diffOf(before as unknown as Record<string, unknown>, values as Record<string, unknown>),
      });
      return after;
    });
    const detail = toDetail(row, await componentsOf(actor.organizationId, row.id));
    setETag(reply, detail.version);
    return detail;
  });

  app.post('/packs/:id/components', { schema: { tags, summary: 'Bestandteil anlegen', params: idParam, body: componentInput, response: { 201: packComponent } } }, async (req, reply) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'write');
    const body = req.body;
    assertMaterialCode(body.validFrom, body.materialCode);
    const name = body.name.trim();
    const replaces = body.source !== 'none' && body.milligrams !== null && body.milligrams !== 0;
    const created = await db.transaction().execute(async (tx) => {
      const pack = await tx.selectFrom('pack').select('id').where('id', '=', req.params.id).where('organization_id', '=', actor.organizationId).forUpdate().executeTakeFirst();
      if (!pack) throw notFound('Packung');
      if (replaces) {
        await tx.updateTable('pack_component').set({ superseded_at: new Date() }).where('pack_id', '=', pack.id).where('name', '=', name).where('superseded_at', 'is', null).execute();
      }
      const row = await tx.insertInto('pack_component').values({
        organization_id: actor.organizationId,
        pack_id: pack.id,
        name,
        material_code: body.materialCode,
        milligrams: body.milligrams,
        source: body.source,
        valid_from: body.validFrom,
      }).returningAll().executeTakeFirstOrThrow();
      await audit(tx, actor.organizationId, actor, {
        action: 'pack.weighed',
        entityType: 'pack',
        entityId: pack.id,
        diff: { component: [null, row.id], name: [null, name], milligrams: [null, body.milligrams], source: [null, body.source], validFrom: [null, body.validFrom] },
      });
      return row;
    });
    reply.status(201);
    return toComponent(created);
  });
};
