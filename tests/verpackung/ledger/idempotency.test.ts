import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { client, reset, setupOrganization, testApp } from '../../helpers.ts';

const ctx = {} as Awaited<ReturnType<typeof testApp>>;
beforeAll(async () => { Object.assign(ctx, await testApp()); });
beforeEach(() => reset(ctx.db));
afterAll(() => ctx.close());

describe('decide replay', () => {
  it('books once when the same key is sent again after a lost response', async () => {
    const { cookie, me } = await setupOrganization(ctx.app);
    const organizationId = me.organization.id;
    const system = await ctx.db.insertInto('packaging_system').values({ organization_id: organizationId, operator_id: 'DE0000000000001', valid_from: '2027-01-01' }).returningAll().executeTakeFirstOrThrow();
    const pack = await ctx.db.insertInto('pack').values({ organization_id: organizationId, name: 'GLAS-250', kind: 'product', valid_from: '2027-01-01' }).returningAll().executeTakeFirstOrThrow();
    const glass = await ctx.db.insertInto('pack_component').values({ organization_id: organizationId, pack_id: pack.id, name: 'Glas', material_code: '10000', milligrams: 210000, source: 'supplier_sheet', valid_from: '2027-01-01' }).returningAll().executeTakeFirstOrThrow();
    const order = await ctx.db.insertInto('shop_order').values({ organization_id: organizationId, external_number: '#1003', ordered_on: '2026-12-31', destination_country: 'DE' }).returningAll().executeTakeFirstOrThrow();
    const line = await ctx.db.insertInto('order_line').values({ organization_id: organizationId, order_id: order.id, quantity: 1, sku: 'GLAS-250' }).returningAll().executeTakeFirstOrThrow();
    const point = await ctx.db.insertInto('open_point').values({ organization_id: organizationId, kind: 'year_unclear', blocks_export: false, order_id: order.id, order_line_id: line.id, pack_component_id: glass.id }).returningAll().executeTakeFirstOrThrow();
    const payload = { reason: 'Versand 2027', outcome: 'book', year: 2027, systemId: system.id };
    const headers = { cookie, 'idempotency-key': randomUUID() };
    const first = await ctx.app.inject({ method: 'POST', url: `/api/v1/open-points/${point.id}/decide`, headers, payload });
    const replay = await ctx.app.inject({ method: 'POST', url: `/api/v1/open-points/${point.id}/decide`, headers, payload });
    expect(first.statusCode).toBe(200);
    expect(replay.statusCode).toBe(200);
    expect(replay.headers['idempotent-replayed']).toBe('true');
    expect(replay.json()).toEqual(first.json());
    const bookings = await ctx.db.selectFrom('booking').select('id').where('organization_id', '=', organizationId).execute();
    expect(bookings).toHaveLength(1);
    const again = client(ctx.app, { cookie });
    expect((await again.post(`/open-points/${point.id}/decide`, { reason: 'nochmal', outcome: 'leave-out' })).status).toBe(409);
    expect(await ctx.db.selectFrom('booking').select('id').where('organization_id', '=', organizationId).execute()).toHaveLength(1);
  });
});
