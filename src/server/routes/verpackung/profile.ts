import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { setETag, versionOf } from '../../http/concurrency.ts';
import { audit, diffOf } from '../../audit.ts';
import { requireActor } from '../../auth/session.ts';
import type { Database } from '../../db.ts';
import { notFound, Problem } from '../../http/problem.ts';
import { requirePermission } from '../../policy.ts';
import { blankText, packagingProfile, packagingProfilePut } from '../../../shared/verpackung/packs.ts';
import { registrationDisagrees } from '../../verpackung/operators.ts';
import type { Selectable } from 'kysely';

const tags = ['packaging'];

const emptyProfile = {
  id: null,
  version: '0',
  producerStatus: 'unknown' as const,
  manufacturerStatus: 'unknown' as const,
  lucidRegistrationNumber: null,
  previousYearMassMg: null,
  servicePackOnly: false,
  defaultShippingPackId: null,
  numbersDisagree: false,
};

function toProfile(row: Selectable<Database['packaging_profile']>, systemNumbers: (string | null)[]) {
  return {
    id: row.id,
    version: versionOf(row.updated_at as Date),
    producerStatus: row.producer_status,
    manufacturerStatus: row.manufacturer_status,
    lucidRegistrationNumber: row.lucid_registration_number,
    previousYearMassMg: row.previous_year_mass_mg,
    servicePackOnly: row.service_pack_only,
    defaultShippingPackId: row.default_shipping_pack_id,
    numbersDisagree: registrationDisagrees(row.lucid_registration_number, systemNumbers),
  };
}

/** Two recorded roles, a typed registration number, and the service-pack tick. None of these is a release. */
export const profileRoutes: FastifyPluginAsyncZod = async (app) => {
  const { db } = app;

  app.get('/packaging/profile', { schema: { tags, summary: 'Verpackungsprofil lesen', response: { 200: packagingProfile } } }, async (req, reply) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'read');
    const row = await db.selectFrom('packaging_profile').selectAll().where('organization_id', '=', actor.organizationId).executeTakeFirst();
    if (!row) return emptyProfile;
    const systems = await db.selectFrom('packaging_system').select('registration_number').where('organization_id', '=', actor.organizationId).execute();
    const profile = toProfile(row, systems.map((system) => system.registration_number));
    setETag(reply, profile.version);
    return profile;
  });

  app.put('/packaging/profile', { schema: { tags, summary: 'Verpackungsprofil speichern', body: packagingProfilePut, response: { 200: packagingProfile } } }, async (req) => {
    const actor = requireActor(req);
    requirePermission(actor, 'packaging', 'write');
    const body = req.body;
    const lucid = blankText(body.lucidRegistrationNumber) ?? null;
    return db.transaction().execute(async (tx) => {
      const before = await tx.selectFrom('packaging_profile').selectAll().where('organization_id', '=', actor.organizationId).forUpdate().executeTakeFirst();
      if (body.defaultShippingPackId) {
        const pack = await tx.selectFrom('pack').select(['id', 'kind']).where('id', '=', body.defaultShippingPackId).where('organization_id', '=', actor.organizationId).executeTakeFirst();
        if (!pack) throw notFound('Packung');
        if (pack.kind !== 'shipping') throw new Problem(422, 'pack-not-shipping', 'Die Standard-Versandpackung muss eine Versandpackung sein.');
      }
      const values = {
        producer_status: body.producerStatus,
        manufacturer_status: body.manufacturerStatus,
        lucid_registration_number: lucid,
        service_pack_only: body.servicePackOnly,
        default_shipping_pack_id: body.defaultShippingPackId,
        ...(body.previousYearMassMg !== undefined ? { previous_year_mass_mg: body.previousYearMassMg } : {}),
      };
      const after = before
        ? await tx.updateTable('packaging_profile').set(values).where('id', '=', before.id).returningAll().executeTakeFirstOrThrow()
        : await tx.insertInto('packaging_profile').values({ organization_id: actor.organizationId, ...values, previous_year_mass_mg: body.previousYearMassMg ?? null }).returningAll().executeTakeFirstOrThrow();
      await audit(tx, actor.organizationId, actor, {
        action: 'profile.updated',
        entityType: 'profile',
        entityId: after.id,
        diff: diffOf((before ?? {}) as Record<string, unknown>, values as Record<string, unknown>),
      });
      const systems = await tx.selectFrom('packaging_system').select('registration_number').where('organization_id', '=', actor.organizationId).execute();
      return toProfile(after, systems.map((system) => system.registration_number));
    });
  });
};
