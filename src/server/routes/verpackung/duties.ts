import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { audit } from '../../audit.ts';
import { requireActor } from '../../auth/session.ts';
import { orgToday } from '../../tenant.ts';
import { requirePermission } from '../../policy.ts';
import { dutiesDto, mgToTonnesText, planWindow, portalDates, previousYearInput, timingOf, yearEndDue } from '../../../shared/verpackung/duties.ts';
import { volumeForYear } from '../../verpackung/thresholds.ts';

const tags = ['packaging'];

/** Deadlines. Display only: no filing, no certificate, no intra-year type code. */
export const dutyRoutes: FastifyPluginAsyncZod = async (app) => {
  const { db } = app;

  async function readDuties(organizationId: string, today: string, planYear: number) {
    const profile = await db
      .selectFrom('packaging_profile')
      .select('previous_year_mass_mg')
      .where('organization_id', '=', organizationId)
      .executeTakeFirst();
    const previousYearMassMg = profile?.previous_year_mass_mg ?? null;
    const timing = timingOf(previousYearMassMg);
    const portal = portalDates(today);
    const bookings = await db
      .selectFrom('booking')
      .select(['material_code', 'milligrams'])
      .where('organization_id', '=', organizationId)
      .where('year', '=', portal.previousYear)
      .execute();
    const volume = volumeForYear(
      portal.previousYear,
      bookings.map((row) => ({ materialCode: row.material_code, milligrams: row.milligrams })),
    );
    const reports =
      timing === 'mirror'
        ? await db
            .selectFrom('report')
            .innerJoin('packaging_system', 'packaging_system.id', 'report.system_id')
            .select(['report.id', 'report.type_code', 'report.period_from', 'report.period_to', 'report.status', 'packaging_system.operator_id'])
            .where('report.organization_id', '=', organizationId)
            .orderBy('report.period_from')
            .orderBy('report.type_code')
            .execute()
        : [];
    const plan = planWindow(today, planYear);
    return dutiesDto.parse({
      today,
      previousYear: portal.previousYear,
      previousYearMassMg,
      previousYearTonnesText: previousYearMassMg === null ? null : mgToTonnesText(previousYearMassMg),
      timing,
      yearEndDue: timing === 'year-end' ? yearEndDue(portal.year) : null,
      saysNoDuty: false,
      mirror:
        timing === 'mirror'
          ? {
              dayCount: null,
              reports: reports.map((row) => ({
                id: row.id,
                typeCode: row.type_code,
                periodFrom: String(row.period_from).slice(0, 10),
                periodTo: String(row.period_to).slice(0, 10),
                operatorId: row.operator_id,
                status: row.status,
              })),
            }
          : null,
      volume: { ...volume, namedDate: portal.namedMay },
      portal: {
        initialPlanLastDay: portal.initialPlanLastDay,
        yearEndLastDay: portal.yearEndLastDay,
        yearEndPassed: portal.yearEndPassed,
        transitionalDeadlinesShown: false,
      },
      initialPlan: plan,
    });
  }

  app.get(
    '/duties',
    {
      schema: {
        tags,
        summary: 'Termine lesen: Meldeweg, Schwellen, Portaltage. Keine Einreichung.',
        querystring: z.object({ planYear: z.coerce.number().int().min(1990).max(2200).optional() }),
        response: { 200: dutiesDto },
      },
    },
    async (req) => {
      const actor = requireActor(req);
      requirePermission(actor, 'packaging', 'read');
      const today = await orgToday(db, actor.organizationId);
      const planYear = req.query.planYear ?? Number(today.slice(0, 4));
      return readDuties(actor.organizationId, today, planYear);
    },
  );

  app.put(
    '/duties/previous-year',
    {
      schema: {
        tags,
        summary: 'Vorjahresmasse speichern. Unbekannt bleibt leer und ist nicht der Weg unter 10 Tonnen.',
        body: previousYearInput,
        response: { 200: dutiesDto },
      },
    },
    async (req) => {
      const actor = requireActor(req);
      requirePermission(actor, 'packaging', 'write');
      const massMg = req.body.massMg;
      await db.transaction().execute(async (tx) => {
        const before = await tx
          .selectFrom('packaging_profile')
          .select('previous_year_mass_mg')
          .where('organization_id', '=', actor.organizationId)
          .executeTakeFirst();
        const row = await tx
          .insertInto('packaging_profile')
          .values({ organization_id: actor.organizationId, previous_year_mass_mg: massMg })
          .onConflict((oc) => oc.column('organization_id').doUpdateSet({ previous_year_mass_mg: massMg }))
          .returning('id')
          .executeTakeFirstOrThrow();
        await audit(tx, actor.organizationId, actor, {
          action: 'profile.updated',
          entityType: 'profile',
          entityId: row.id,
          diff: { previousYearMassMg: [before?.previous_year_mass_mg ?? null, massMg] },
        });
      });
      const today = await orgToday(db, actor.organizationId);
      return readDuties(actor.organizationId, today, Number(today.slice(0, 4)));
    },
  );
};
