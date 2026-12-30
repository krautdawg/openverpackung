import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../../../src/server/policy.ts';
import { writeBooking } from '../../../src/server/verpackung/book.ts';
import { filesBlocked } from '../../../src/server/verpackung/openPoints.ts';
import { client, reset, setupOrganization, testApp, userWithRole } from '../../helpers.ts';

const ctx = {} as Awaited<ReturnType<typeof testApp>>;
beforeAll(async () => { Object.assign(ctx, await testApp()); });
beforeEach(() => reset(ctx.db));
afterAll(() => ctx.close());

async function org() {
  const { cookie, me } = await setupOrganization(ctx.app);
  const organizationId = me.organization.id;
  const system = await ctx.db.insertInto('packaging_system').values({ organization_id: organizationId, operator_id: 'DE0000000000001', valid_from: '2027-01-01' }).returningAll().executeTakeFirstOrThrow();
  const pack = await ctx.db.insertInto('pack').values({ organization_id: organizationId, name: 'GLAS-250', kind: 'product', valid_from: '2027-01-01' }).returningAll().executeTakeFirstOrThrow();
  const actor: Actor = { kind: 'user', id: me.id, userId: me.id, name: me.name, organizationId, grants: [] };
  return { cookie, me, organizationId, system, pack, actor, api: client(ctx.app, { cookie }) };
}

async function component(organizationId: string, packId: string, name: string, materialCode: string, milligrams: number | null, source: 'weighed' | 'supplier_sheet' | 'none') {
  return ctx.db.insertInto('pack_component').values({ organization_id: organizationId, pack_id: packId, name, material_code: materialCode, milligrams, source, valid_from: '2027-01-01' }).returningAll().executeTakeFirstOrThrow();
}

describe('ledger', () => {
  it('stores one rounded sum and keeps 12500 mg on the booking', async () => {
    const { organizationId, pack, system, api } = await org();
    const cup = await component(organizationId, pack.id, 'Becher', '68000', 12500, 'weighed');
    const created = await api.post('/bookings', { kind: 'piece', year: 2027, systemId: system.id, packComponentId: cup.id, count: 1 });
    expect(created.status).toBe(201);
    const booking = await ctx.db.selectFrom('booking').selectAll().where('id', '=', created.body.id).executeTakeFirstOrThrow();
    expect(booking.milligrams).toBe(12500);
    const year = await api.get('/bookings?year=2027');
    expect(year.status).toBe(200);
    const line = year.body.groups[0].sums[0];
    expect(line).toMatchObject({ materialCode: '68000', milligramsRaw: 12500, massText: '0,013', sheetText: '0,013', fileText: '0,013' });
    expect(line.sheetText).toBe(line.fileText);
    expect(line.origins).toEqual([expect.objectContaining({ bookingId: booking.id, componentName: 'Becher', packName: 'GLAS-250', sourceKind: 'piece' })]);
    expect(year.body.files).toEqual({ blocked: false, sheet: 'open', lucid: 'open' });
  });

  it('adds a piece calculation and leaves the weighing', async () => {
    const { organizationId, pack, system, actor, api } = await org();
    const tape = await component(organizationId, pack.id, 'Klebeband', '50000', 3000, 'weighed');
    const lid = await component(organizationId, pack.id, 'Deckel', '50000', 4000, 'supplier_sheet');
    const order = await ctx.db.insertInto('shop_order').values({ organization_id: organizationId, external_number: '#1001', ordered_on: '2027-03-02', destination_country: 'DE' }).returningAll().executeTakeFirstOrThrow();
    const shipment = await ctx.db.insertInto('shipment').values({ organization_id: organizationId, order_id: order.id, shipped_on: '2027-03-02', pack_id: pack.id, counted: true }).returningAll().executeTakeFirstOrThrow();
    const weighing = await ctx.db.transaction().execute((tx) => writeBooking(tx, actor, { year: 2027, systemId: system.id, materialCode: '50000', milligrams: 6000, sourceKind: 'shipment', shipmentId: shipment.id, packComponentId: tape.id }));
    const before = await ctx.db.selectFrom('booking').selectAll().where('id', '=', weighing.id).executeTakeFirstOrThrow();
    const added = await api.post('/bookings', { kind: 'piece', year: 2027, systemId: system.id, packComponentId: lid.id, count: 10 });
    expect(added.status).toBe(201);
    const after = await ctx.db.selectFrom('booking').selectAll().where('id', '=', weighing.id).executeTakeFirstOrThrow();
    expect(after).toMatchObject({ milligrams: before.milligrams, source_kind: 'shipment', pack_component_id: tape.id });
    const piece = await ctx.db.selectFrom('booking').selectAll().where('id', '=', added.body.id).executeTakeFirstOrThrow();
    expect(piece).toMatchObject({ milligrams: 40000, source_kind: 'piece', count: 10, pack_component_id: lid.id });
    const tapeWeight = await ctx.db.selectFrom('pack_component').select('milligrams').where('id', '=', tape.id).executeTakeFirstOrThrow();
    expect(tapeWeight.milligrams).toBe(3000);
    const year = await api.get('/bookings?year=2027');
    expect(year.body.groups[0].sums.find((row: { materialCode: string }) => row.materialCode === '50000').massText).toBe('0,046');
  });

  it('opens a mismatch of 0,002 kg and closes both files until the quantity matches', async () => {
    const { organizationId, pack, system, api, cookie } = await org();
    const plastic = await component(organizationId, pack.id, 'Deckel', '50000', 18000, 'supplier_sheet');
    expect((await api.post('/bookings', { kind: 'piece', year: 2027, systemId: system.id, packComponentId: plastic.id, count: 1 })).status).toBe(201);
    const typed = await api.post('/bookings', { kind: 'typed', year: 2027, systemId: system.id, materialCode: '50000', massText: '0,020' });
    expect(typed.status).toBe(201);
    expect(typed.body.differenceText).toBe('0,002');
    expect(typed.body.files).toEqual({ blocked: true, sheet: 'closed', lucid: 'closed' });
    const year = await api.get('/bookings?year=2027');
    expect(year.body.files.sheet).toBe('closed');
    expect(year.body.files.lucid).toBe('closed');
    expect(year.body.heldOut).toEqual([expect.objectContaining({ kind: 'mismatch', differenceText: '0,002', blocksExport: true })]);
    const open = await api.get('/open-points?status=open&year=2027');
    expect(open.body.items[0].differenceText).toBe('0,002');
    expect(await filesBlocked(ctx.db, organizationId, { year: 2027, systemId: system.id })).toBe(true);
    const audits = await ctx.db.selectFrom('audit_event').select('action').where('entity_id', '=', year.body.heldOut[0].id).execute();
    expect(audits.map((row) => row.action)).not.toContain('open_point.decided');

    const aligned = await api.post('/bookings', { kind: 'typed', year: 2027, systemId: system.id, materialCode: '50000', massText: '0,018' });
    expect(aligned.body.differenceText).toBeNull();
    expect(aligned.body.files.blocked).toBe(false);
    expect((await api.get('/open-points?status=open&year=2027')).body.items).toEqual([]);

    const decidedOnly = await ctx.app.inject({ method: 'PATCH', url: `/api/v1/open-points/${year.body.heldOut[0].id}/decide`, headers: { cookie }, payload: { reason: 'nein', outcome: 'leave-out' } });
    expect(decidedOnly.statusCode).toBe(404);
  });

  it('decides a year only through the decide route and books that year alone', async () => {
    const { organizationId, pack, system, api } = await org();
    const glass = await component(organizationId, pack.id, 'Glas', '10000', 210000, 'supplier_sheet');
    const order = await ctx.db.insertInto('shop_order').values({ organization_id: organizationId, external_number: '#1003', ordered_on: '2026-12-31', destination_country: 'DE' }).returningAll().executeTakeFirstOrThrow();
    const line = await ctx.db.insertInto('order_line').values({ organization_id: organizationId, order_id: order.id, quantity: 1, sku: 'GLAS-250' }).returningAll().executeTakeFirstOrThrow();
    const point = await ctx.db.insertInto('open_point').values({ organization_id: organizationId, kind: 'year_unclear', blocks_export: false, order_id: order.id, order_line_id: line.id, pack_component_id: glass.id }).returningAll().executeTakeFirstOrThrow();
    const missing = await api.post(`/open-points/${point.id}/decide`, { reason: 'noch offen', outcome: 'book' });
    expect(missing.status).toBe(422);
    expect(missing.body.type).toMatch(/year-required$/);
    expect(await ctx.db.selectFrom('booking').select('id').where('organization_id', '=', organizationId).execute()).toEqual([]);
    const decided = await api.post(`/open-points/${point.id}/decide`, { reason: 'Versand 2027', outcome: 'book', year: 2027, systemId: system.id });
    expect(decided.status).toBe(200);
    expect(decided.body.status).toBe('decided');
    const booking = await ctx.db.selectFrom('booking').selectAll().where('organization_id', '=', organizationId).executeTakeFirstOrThrow();
    expect(booking).toMatchObject({ year: 2027, milligrams: 210000, source_kind: 'order_line', order_line_id: line.id });
    expect((await api.get('/bookings?year=2026')).body.groups).toEqual([]);
    expect((await api.get('/bookings?year=2027')).body.groups[0].sums[0].massText).toBe('0,210');
    const audit = await ctx.db.selectFrom('audit_event').select('action').where('entity_id', '=', point.id).executeTakeFirstOrThrow();
    expect(audit.action).toBe('open_point.decided');
    expect((await api.post(`/open-points/${point.id}/decide`, { reason: 'nochmal', outcome: 'leave-out' })).status).toBe(409);
  });

  it('keeps a foreign destination and a missing weight out, and credits a decided refund to -0,013', async () => {
    const { organizationId, pack, api } = await org();
    const cup = await component(organizationId, pack.id, 'Becher', '68000', 12500, 'weighed');
    const empty = await component(organizationId, pack.id, 'Ohne', '68000', null, 'none');
    const abroad = await ctx.db.insertInto('shop_order').values({ organization_id: organizationId, external_number: '#1002', destination_country: 'FR' }).returningAll().executeTakeFirstOrThrow();
    const foreign = await ctx.db.insertInto('open_point').values({ organization_id: organizationId, kind: 'foreign', blocks_export: false, order_id: abroad.id, year: 2027 }).returning('id').executeTakeFirstOrThrow();
    expect((await api.post(`/open-points/${foreign.id}/decide`, { reason: 'doch DE', outcome: 'book', year: 2027 })).status).toBe(422);
    const missing = await ctx.db.insertInto('open_point').values({ organization_id: organizationId, kind: 'missing_weight', blocks_export: false, pack_component_id: empty.id, year: 2027 }).returning('id').executeTakeFirstOrThrow();
    const year = await api.get('/bookings?year=2027');
    expect(year.body.files.blocked).toBe(false);
    expect(year.body.heldOut.map((row: { kind: string }) => row.kind).sort()).toEqual(['foreign', 'missing_weight']);
    expect((await api.post(`/open-points/${missing.id}/decide`, { reason: 'zählt nicht', outcome: 'book', year: 2027 })).status).toBe(422);

    const order = await ctx.db.insertInto('shop_order').values({ organization_id: organizationId, external_number: '#1004', destination_country: 'DE', financial_status: 'refunded' }).returningAll().executeTakeFirstOrThrow();
    const line = await ctx.db.insertInto('order_line').values({ organization_id: organizationId, order_id: order.id, quantity: 1 }).returningAll().executeTakeFirstOrThrow();
    const refund = await ctx.db.insertInto('open_point').values({ organization_id: organizationId, kind: 'refund', blocks_export: false, order_id: order.id, order_line_id: line.id, pack_component_id: cup.id, year: 2027 }).returning('id').executeTakeFirstOrThrow();
    const credited = await api.post(`/open-points/${refund.id}/decide`, { reason: 'Gutschrift', outcome: 'credit' });
    expect(credited.status).toBe(200);
    const booking = await ctx.db.selectFrom('booking').selectAll().where('organization_id', '=', organizationId).executeTakeFirstOrThrow();
    expect(booking.milligrams).toBe(-12500);
    expect((await api.get('/bookings?year=2027')).body.groups[0].sums[0].massText).toBe('-0,013');
  });

  it('rejects a 2027 piece of code 60000 and a reader write', async () => {
    const { organizationId, pack, system, api, cookie } = await org();
    const old = await component(organizationId, pack.id, 'Alt', '60000', 1000, 'weighed');
    const refused = await api.post('/bookings', { kind: 'piece', year: 2027, systemId: system.id, packComponentId: old.id, count: 1 });
    expect(refused.status).toBe(422);
    expect(refused.body.type).toMatch(/code-not-for-year$/);
    expect(await ctx.db.selectFrom('booking').select('id').where('organization_id', '=', organizationId).execute()).toEqual([]);
    const reader = client(ctx.app, { cookie: await userWithRole(ctx.app, cookie, 'Lesezugriff') });
    expect((await reader.post('/bookings', { kind: 'piece', year: 2027, systemId: system.id, packComponentId: old.id, count: 1 })).status).toBe(403);
    expect((await reader.get('/bookings?year=2027')).status).toBe(200);
  });

  it('closes both files when a blocking point is open and omits a zero line', async () => {
    const { organizationId, pack, system, actor, api } = await org();
    const glass = await component(organizationId, pack.id, 'Glas', '10000', 400, 'weighed');
    await ctx.db.transaction().execute((tx) => writeBooking(tx, actor, { year: 2027, systemId: system.id, materialCode: '10000', milligrams: 400, sourceKind: 'piece', packComponentId: glass.id, count: 1 }));
    await ctx.db.transaction().execute((tx) => writeBooking(tx, actor, { year: 2027, systemId: system.id, materialCode: '10000', milligrams: -400, sourceKind: 'piece', packComponentId: glass.id, count: 1 }));
    expect((await api.get('/bookings?year=2027')).body.groups.flatMap((group: { sums: unknown[] }) => group.sums)).toEqual([]);
    await ctx.db.insertInto('open_point').values({ organization_id: organizationId, kind: 'second_system', blocks_export: true, year: 2027 }).execute();
    const blocked = await api.get('/bookings?year=2027');
    expect(blocked.body.files).toEqual({ blocked: true, sheet: 'closed', lucid: 'closed' });
  });
});
