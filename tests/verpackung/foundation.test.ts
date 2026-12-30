import { readdirSync, readFileSync } from 'node:fs';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { toolsFrom } from '../../src/server/agents/mcp.ts';
import { writeBooking } from '../../src/server/verpackung/book.ts';
import { codeForYear, refuseReportType } from '../../src/server/verpackung/codes.ts';
import { dropPersonalColumns } from '../../src/server/verpackung/import/drop.ts';
import { retainUntil } from '../../src/server/verpackung/retain.ts';
import { roundKg } from '../../src/server/verpackung/round.ts';
import { storedSum } from '../../src/server/verpackung/sum.ts';
import { AGENT_HIDDEN_PATHS } from '../../src/server/policy.ts';
import type { Actor } from '../../src/server/policy.ts';
import { Problem } from '../../src/server/http/problem.ts';
import { client, reset, setupOrganization, testApp } from '../helpers.ts';

const ctx = await testApp();
afterAll(() => ctx.close());
beforeEach(() => reset(ctx.db));

const OPERATIONS: Record<string, string> = {
  'get /api/v1/packaging/profile': 'getPackagingProfile',
  'put /api/v1/packaging/profile': 'putPackagingProfile',
  'get /api/v1/packaging/systems': 'getPackagingSystems',
  'post /api/v1/packaging/systems': 'postPackagingSystems',
  'patch /api/v1/packaging/systems/{id}': 'patchPackagingSystemsId',
  'get /api/v1/packs': 'getPacks',
  'post /api/v1/packs': 'postPacks',
  'get /api/v1/packs/{id}': 'getPacksId',
  'patch /api/v1/packs/{id}': 'patchPacksId',
  'post /api/v1/packs/{id}/components': 'postPacksIdComponents',
  'get /api/v1/orders': 'getOrders',
  'post /api/v1/orders': 'postOrders',
  'post /api/v1/imports': 'postImports',
  'post /api/v1/imports/{id}/commit': 'postImportsIdCommit',
  'post /api/v1/imports/{id}/undo': 'postImportsIdUndo',
  'get /api/v1/bookings': 'getBookings',
  'post /api/v1/bookings': 'postBookings',
  'get /api/v1/open-points': 'getOpenPoints',
  'post /api/v1/open-points/{id}/decide': 'postOpenPointsIdDecide',
  'get /api/v1/reports': 'getReports',
  'post /api/v1/reports': 'postReports',
  'post /api/v1/reports/{id}/confirm': 'postReportsIdConfirm',
  'get /api/v1/reports/{id}/sheet': 'getReportsIdSheet',
  'get /api/v1/reports/{id}/xml': 'getReportsIdXml',
  'get /api/v1/duties': 'getDuties',
  'put /api/v1/duties/previous-year': 'putDutiesPreviousYear',
  'post /api/v1/packs/{id}/files': 'postPacksIdFiles',
};

describe('packaging foundation', () => {
  it('rounds once, half away from zero, to three decimal kilograms', () => {
    expect(roundKg(12500)).toEqual({ milligrams: 13000, massText: '0,013' });
    expect(roundKg(-12500)).toEqual({ milligrams: -13000, massText: '-0,013' });
    expect(roundKg(630000)).toEqual({ milligrams: 630000, massText: '0,630' });
    expect(roundKg(1500).massText).toBe('0,002');
    expect(roundKg(1499).massText).toBe('0,001');
    expect(storedSum([{ materialCode: '68000', milligrams: 12500 }, { materialCode: '10000', milligrams: 400 }, { materialCode: '10000', milligrams: -400 }])).toEqual([
      { materialCode: '68000', milligramsRaw: 12500, milligrams: 13000, massText: '0,013' },
    ]);
  });

  it('keeps 60000 until 2026 and 68000 from 2027, and refuses HMM1 as a product limit', () => {
    expect(codeForYear(2026, '60000')).toBe(true);
    expect(codeForYear(2026, '68000')).toBe(false);
    expect(codeForYear(2027, '60000')).toBe(false);
    expect(codeForYear(2027, '68000')).toBe(true);
    expect(codeForYear(2027, '39000')).toBe(false);
    expect(() => refuseReportType('HMM1')).toThrow(Problem);
    try {
      refuseReportType('HMM1');
    } catch (error) {
      expect(error).toMatchObject({ type: 'not-in-version-1', status: 422 });
    }
  });

  it('drops name columns and keeps the longer retention date unless reuse is recorded as no', () => {
    expect(dropPersonalColumns({ 'E-Mail': 'a@b.de', Menge: 2, sku: 'becher' })).toEqual({ Menge: 2, sku: 'becher' });
    expect(retainUntil(2027, 'recorded_yes', false)).toBe('2032-12-31');
    expect(retainUntil(2027, 'recorded_yes', true)).toBe('2037-12-31');
    expect(retainUntil(2027, 'unknown', false)).toBe('2037-12-31');
  });

  it('registers the section 2 operations and hides only imports and report bytes', async () => {
    const spec = ctx.app.swagger() as { paths: Record<string, Record<string, { operationId?: string }>> };
    const found: Record<string, string> = {};
    for (const [path, methods] of Object.entries(spec.paths)) {
      for (const [method, op] of Object.entries(methods)) {
        if (op.operationId && OPERATIONS[`${method} ${path}`]) found[`${method} ${path}`] = op.operationId;
      }
    }
    expect(found).toEqual(OPERATIONS);
    const names = toolsFrom(spec).map((tool) => tool.name);
    expect(names).toContain('getPacks');
    expect(names).toContain('postBookings');
    expect(names).not.toContain('postImports');
    expect(names).not.toContain('getReportsIdXml');
    expect(AGENT_HIDDEN_PATHS.test('/packs')).toBe(false);
  });

  it('serves the packaging routes and grants the new modules', async () => {
    const { cookie, me } = await setupOrganization(ctx.app);
    const admin = client(ctx.app, { cookie });
    const packs = await admin.get('/packs');
    expect(packs.status).not.toBe(501);
    expect(packs.body.type ?? '').not.toMatch(/not-built$/);
    expect((await admin.post('/packs', { name: 'Becher' })).status).not.toBe(501);
    expect((await admin.put('/duties/previous-year', { previousYearMassMg: 1 })).status).not.toBe(501);
    const missingKey = await ctx.app.inject({ method: 'POST', url: '/api/v1/packs', headers: { cookie }, payload: {} });
    expect(missingKey.statusCode).toBe(400);
    const roles = await ctx.db.selectFrom('role').select(['builtin_key', 'permissions']).where('organization_id', '=', me.organization.id).execute();
    expect(roles.find((role) => role.builtin_key === 'admin')?.permissions).toMatchObject({ packaging: 'write', reports: 'write' });
    expect(roles.find((role) => role.builtin_key === 'reader')?.permissions).toMatchObject({ packaging: 'read', reports: 'read' });
  });

  it('keeps the database rules and leaves chassis migrations alone', async () => {
    const { cookie, me } = await setupOrganization(ctx.app);
    const org = me.organization.id;
    const files = readdirSync('migrations').filter((name) => name.endsWith('.sql'));
    expect(files.filter((name) => name.startsWith('1000'))).toEqual(['1000_packaging.sql']);
    expect(files.some((name) => /^0\d{3}/.test(name) && name.includes('packaging'))).toBe(false);
    const body = readFileSync('migrations/1000_packaging.sql', 'utf8');
    expect(body).not.toMatch(/person_id/);
    expect(body).toMatch(/H\[PMJNA\]M1/);
    const columns = await sql<{ table_name: string }>`
      select table_name from information_schema.columns
      where table_schema = 'public' and column_name = 'person_id' and table_name in ('packaging_profile', 'packaging_system', 'pack', 'pack_component', 'pack_file', 'shop_order', 'order_line', 'shipment', 'order_import', 'import_row', 'booking', 'open_point', 'typed_quantity', 'report', 'report_line', 'report_booking', 'report_blob')
    `.execute(ctx.db);
    expect(columns.rows).toEqual([]);

    await expect(sql`insert into packaging_system (organization_id, operator_id, valid_from) values (${org}, 'DE1', '2027-01-01')`.execute(ctx.db)).rejects.toThrow();
    const system = await ctx.db.insertInto('packaging_system').values({ organization_id: org, operator_id: 'DE0000000000001', valid_from: '2027-01-01' }).returning('id').executeTakeFirstOrThrow();
    const pack = await ctx.db.insertInto('pack').values({ organization_id: org, name: 'Becher', kind: 'product', valid_from: '2027-01-01' }).returning('id').executeTakeFirstOrThrow();
    const component = await ctx.db.insertInto('pack_component').values({ organization_id: org, pack_id: pack.id, name: 'Becher', material_code: '68000', milligrams: 12500, source: 'weighed', valid_from: '2027-01-01' }).returning('id').executeTakeFirstOrThrow();
    const unweighed = await ctx.db.insertInto('pack_component').values({ organization_id: org, pack_id: pack.id, name: 'Deckel', material_code: '68000', milligrams: null, source: 'none', valid_from: '2027-01-01' }).returning('id').executeTakeFirstOrThrow();
    await expect(sql`insert into booking (organization_id, year, material_code, milligrams, source_kind, pack_component_id, count) values (${org}, 2027, '68000', 12500, 'piece', ${unweighed.id}, 1)`.execute(ctx.db)).rejects.toThrow();

    const actor: Actor = { kind: 'user', id: me.id, userId: me.id, name: me.name, organizationId: org, grants: [] };
    const booking = await ctx.db.transaction().execute((tx) => writeBooking(tx, actor, { year: 2027, systemId: system.id, materialCode: '68000', milligrams: 12500, sourceKind: 'piece', packComponentId: component.id, count: 10 }));
    await expect(ctx.db.updateTable('booking').set({ milligrams: 1 }).where('id', '=', booking.id).execute()).rejects.toThrow();
    const audit = await ctx.db.selectFrom('audit_event').select('action').where('entity_id', '=', booking.id).executeTakeFirstOrThrow();
    expect(audit.action).toBe('booking.added');
    await expect(writeBooking(ctx.db, actor, { year: 2027, systemId: system.id, materialCode: '60000', milligrams: 12500, sourceKind: 'piece', packComponentId: component.id, count: 1 })).rejects.toMatchObject({ type: 'code-not-for-year' });
    await expect(sql`insert into report (organization_id, year, type_code, period_from, period_to, system_id) values (${org}, 2027, 'HMM1', '2027-01-01', '2027-12-31', ${system.id})`.execute(ctx.db)).rejects.toThrow();
    await expect(sql`insert into report (organization_id, year, type_code, period_from, period_to, system_id) values (${org}, 2027, 'HPM1', '2027-12-31', '2028-01-01', ${system.id})`.execute(ctx.db)).rejects.toThrow();
    expect(cookie).toContain('ov_session=');
  });
});
