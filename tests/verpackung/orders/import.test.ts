import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'kysely';
import { client, reset, setupOrganization, testApp, userWithRole } from '../../helpers.ts';

const ctx = await testApp();
afterAll(() => ctx.close());

const SAMPLE = [
  'Name,Created at,Financial Status,Fulfillment Status,Shipping Country,Lineitem sku,Lineitem quantity,Lineitem requires shipping,E-Mail,Customer Name,Phone,Street',
  '#1001,2027-03-02 10:15:00 +0100,paid,fulfilled,DE,GLAS-250,2,true,ada@example.com,Ada Lovelace,+49170111222,Lindenweg 1',
  '#1001,,,,,BECHER,1,true,,,,',
  '#1002,2027-03-04 11:00:00 +0100,paid,fulfilled,FR,GLAS-250,1,true,ada@example.com,Ada Lovelace,+49170111222,Lindenweg 1',
  '#1003,2027-03-05 09:40:00 +0100,paid,fulfilled,DE,GLAS-250,1,true,ada@example.com,Ada Lovelace,+49170111222,Lindenweg 1',
  '#1004,2027-03-06 16:05:00 +0100,refunded,fulfilled,DE,GLAS-250,1,true,ada@example.com,Ada Lovelace,+49170111222,Lindenweg 1',
].join('\n');

describe('orders and import', () => {
  let cookie: string;
  let org: string;
  let api: ReturnType<typeof client>;

  beforeEach(async () => {
    await reset(ctx.db);
    const setup = await setupOrganization(ctx.app);
    cookie = setup.cookie;
    org = setup.me.organization.id as string;
    api = client(ctx.app, { cookie });
    await seedPacks(org);
  });

  it('drops personal columns, keeps the follow-up country, and books a German shipment once', async () => {
    const preview = await api.post('/imports', { fileName: 'liste.csv', text: SAMPLE });
    expect(preview.status).toBe(201);
    expect(JSON.stringify(preview.body)).not.toContain('ada@example.com');
    expect(JSON.stringify(preview.body)).not.toContain('Lindenweg');
    expect(JSON.stringify(preview.body)).not.toContain('Ada Lovelace');
    expect(preview.body.dropped).toEqual(expect.arrayContaining(['E-Mail', 'Customer Name', 'Phone', 'Street']));
    const first = preview.body.orders.find((o: { externalNumber: string }) => o.externalNumber === '#1001');
    expect(first.destinationCountry).toBe('DE');
    expect(first.lines).toHaveLength(2);
    expect(first.counted).toBe(true);
    expect(preview.body.orders.find((o: { externalNumber: string }) => o.externalNumber === '#1002').counted).toBe(false);
    expect(preview.body.orders.find((o: { externalNumber: string }) => o.externalNumber === '#1004').openPoints).toContain('refund');

    const committed = await api.post(`/imports/${preview.body.id}/commit`);
    expect(committed.status).toBe(200);
    expect(committed.body.committed).toBe(4);
    expect(committed.body.skipped).toEqual([]);

    const again = await api.post(`/imports/${preview.body.id}/commit`);
    expect(again.status).toBe(200);
    expect(again.body.committed).toBe(4);
    expect(await bookingCount()).toBe(again.body.bookings);

    const list = await api.get('/orders');
    expect(list.status).toBe(200);
    expect(JSON.stringify(list.body)).not.toContain('ada@example.com');
    const sums = sumsOf(list.body.items);
    expect(sums['10000']).toBe(630000);
    expect(sums['20000']).toBe(360000);
    expect(sums['50000']).toBe(18000);
    expect(sums['68000']).toBeUndefined();
    const glass = list.body.items.find((o: { externalNumber: string }) => o.externalNumber === '#1001');
    expect(glass.counted).toBe(true);
    expect(glass.destinationCountry).toBe('DE');
    expect(glass.openPoints.map((p: { kind: string }) => p.kind)).toContain('missing_weight');
    expect(list.body.items.find((o: { externalNumber: string }) => o.externalNumber === '#1002').bookingCount).toBe(0);
    expect(list.body.items.find((o: { externalNumber: string }) => o.externalNumber === '#1004').openPoints.map((p: { kind: string }) => p.kind)).toContain('refund');
    const flags = await ctx.db.selectFrom('open_point').select(['kind', 'blocks_export']).execute();
    for (const row of flags) {
      expect(row.blocks_export, row.kind).toBe(row.kind === 'second_system' || row.kind === 'code');
    }
    expect(await shipmentCount('#1001')).toBe(1);
    expect(await shipmentCount('#1003')).toBe(1);

    const stored = JSON.stringify(await ctx.db.selectFrom('import_row').select(['cleaned']).execute())
      + JSON.stringify(await ctx.db.selectFrom('audit_event').select(['diff']).execute())
      + JSON.stringify(await ctx.db.selectFrom('shop_order').selectAll().execute());
    expect(stored).not.toContain('ada@example.com');
    expect(stored).not.toContain('Lindenweg');
    expect(stored).not.toContain('Ada Lovelace');
    expect(stored).toContain('#1001');

    const repeat = await api.post('/imports', { fileName: 'liste.csv', text: SAMPLE });
    expect(repeat.body.warnings.map((w: { externalNumber: string }) => w.externalNumber).sort()).toEqual(['#1001', '#1002', '#1003', '#1004']);
    const skipped = await api.post(`/imports/${repeat.body.id}/commit`);
    expect(skipped.body.committed).toBe(0);
    expect(skipped.body.skipped).toHaveLength(4);
    expect(await bookingCount()).toBe(again.body.bookings);
  });

  it('stores a French order, an undecided country and an unclear year without booking them', async () => {
    const text = [
      'Name,Created at,Shipped at,Shipping Country,Financial Status,Lineitem sku,Lineitem quantity',
      '#2001,2027-03-02,,FR,paid,GLAS-250,1',
      '#2002,2027-03-02,,,paid,GLAS-250,1',
      '#2003,2026-12-31,2027-01-02,DE,paid,GLAS-250,1',
      '#2004,2026 und 2027,,DE,paid,GLAS-250,1',
      '#2005,02/03/2027,,DE,paid,GLAS-250,1',
    ].join('\n');
    const preview = await api.post('/imports', { fileName: 'sonder.csv', text });
    expect(preview.status).toBe(201);
    expect(preview.body.errors.map((e: { code: string }) => e.code)).toContain('unreadable-date');
    const committed = await api.post(`/imports/${preview.body.id}/commit`);
    expect(committed.status).toBe(200);
    const list = await api.get('/orders');
    const by = (n: string) => list.body.items.find((o: { externalNumber: string }) => o.externalNumber === n);
    expect(by('#2001').destinationCountry).toBe('FR');
    expect(by('#2001').bookingCount).toBe(0);
    expect(by('#2001').openPoints.map((p: { kind: string }) => p.kind)).toContain('foreign');
    expect(by('#2002').destinationCountry).toBeNull();
    expect(by('#2002').bookingCount).toBe(0);
    expect(by('#2003').openPoints.map((p: { kind: string }) => p.kind)).toContain('year_unclear');
    expect(by('#2003').bookingCount).toBe(0);
    expect(by('#2004').openPoints.map((p: { kind: string }) => p.kind)).toContain('year_unclear');
    expect(by('#2005')).toBeUndefined();
  });

  it('remembers a header map and refuses to undo an exported booking by name', async () => {
    const headers = 'Bestellnr,Tag,Ziel,Artikel,Stück';
    const first = [
      headers,
      '#3001,2027-03-02,DE,GLAS-250,1',
    ].join('\n');
    const mapping = { Bestellnr: 'external_number', Tag: 'ordered_on', Ziel: 'destination_country', Artikel: 'sku', 'Stück': 'quantity' };
    const preview = await api.post('/imports', { fileName: 'eigen.csv', text: first, mapping });
    expect(preview.status).toBe(201);
    expect(preview.body.orders).toHaveLength(1);
    const committed = await api.post(`/imports/${preview.body.id}/commit`);
    expect(committed.body.committed).toBe(1);

    const second = await api.post('/imports', { fileName: 'eigen-2.csv', text: [headers, '#3002,04.03.2027,DE,GLAS-250,1'].join('\n') });
    expect(second.body.orders[0].externalNumber).toBe('#3002');
    expect(second.body.orders[0].orderedOn).toBe('2027-03-04');
    expect(second.body.mapping.Bestellnr).toBe('external_number');

    const booking = await ctx.db.selectFrom('booking').select('id').where('organization_id', '=', org).executeTakeFirstOrThrow();
    const system = await ctx.db.selectFrom('packaging_system').select('id').where('organization_id', '=', org).executeTakeFirstOrThrow();
    const report = await ctx.db.insertInto('report').values({
      organization_id: org,
      year: 2027,
      type_code: 'HJM1',
      period_from: '2027-01-01',
      period_to: '2027-12-31',
      system_id: system.id,
      status: 'exported',
    }).returning('id').executeTakeFirstOrThrow();
    await ctx.db.insertInto('report_booking').values({ organization_id: org, report_id: report.id, booking_id: booking.id }).execute();
    const refused = await api.post(`/imports/${preview.body.id}/undo`);
    expect(refused.status).toBe(409);
    expect(refused.body.detail).toContain('2027 HJM1');
    expect(refused.body.report).toBe('2027 HJM1');
    expect(await bookingCount()).toBeGreaterThan(0);

    await ctx.db.deleteFrom('report_booking').where('report_id', '=', report.id).execute();
    const undone = await api.post(`/imports/${preview.body.id}/undo`);
    expect(undone.status).toBe(200);
    expect(await bookingCount()).toBe(0);
    const gone = await api.get('/orders');
    expect(gone.body.items.find((o: { externalNumber: string }) => o.externalNumber === '#3001')).toBeUndefined();
  });

  it('keeps a manual order with two years and lets a reader only read', async () => {
    const created = await api.post('/orders', {
      externalNumber: '#4001',
      orderedOn: '2026-12-01',
      shippedOn: '2027-01-02',
      destinationCountry: 'DE',
      financialStatus: 'paid',
      lines: [{ sku: 'GLAS-250', quantity: 1 }],
    });
    expect(created.status).toBe(201);
    expect(created.body.openPoints.map((p: { kind: string }) => p.kind)).toContain('year_unclear');
    expect(created.body.bookingCount).toBe(0);
    expect(JSON.stringify(created.body)).not.toContain('Erika');

    const reader = client(ctx.app, { cookie: await userWithRole(ctx.app, cookie, 'Lesezugriff', 'lesen@example.org') });
    expect((await reader.get('/orders')).status).toBe(200);
    expect((await reader.post('/orders', { lines: [{ quantity: 1 }] })).status).toBe(403);
    expect((await reader.post('/imports', { fileName: 'x.csv', text: 'Name\n#1' })).status).toBe(403);
  });
});

function sumsOf(items: { bookedMilligrams: { materialCode: string; milligrams: number }[] }[]) {
  const sums: Record<string, number> = {};
  for (const item of items) for (const row of item.bookedMilligrams) sums[row.materialCode] = (sums[row.materialCode] ?? 0) + row.milligrams;
  return sums;
}

async function bookingCount() {
  const row = await sql<{ n: string }>`select count(*)::text as n from booking`.execute(ctx.db);
  return Number(row.rows[0]?.n ?? 0);
}

async function shipmentCount(number: string) {
  const row = await sql<{ n: string }>`
    select count(*)::text as n from shipment s join shop_order o on o.id = s.order_id where o.external_number = ${number}
  `.execute(ctx.db);
  return Number(row.rows[0]?.n ?? 0);
}

async function seedPacks(organizationId: string) {
  await ctx.db.insertInto('packaging_system').values({
    organization_id: organizationId,
    operator_id: 'DE0000000000001',
    registration_number: 'BEISPIEL-NICHT-ECHT',
    valid_from: '2027-01-01',
  }).execute();
  const shipping = await ctx.db.insertInto('pack').values({
    organization_id: organizationId, name: 'KARTON-S', kind: 'shipping', sku: 'KARTON-S', valid_from: '2027-01-01',
  }).returning('id').executeTakeFirstOrThrow();
  await ctx.db.insertInto('pack_component').values([
    { organization_id: organizationId, pack_id: shipping.id, name: 'Karton', material_code: '20000', milligrams: 180000, source: 'weighed', valid_from: '2027-01-01' },
    { organization_id: organizationId, pack_id: shipping.id, name: 'Klebeband', material_code: '50000', milligrams: 3000, source: 'weighed', valid_from: '2027-01-01' },
  ]).execute();
  const glass = await ctx.db.insertInto('pack').values({
    organization_id: organizationId, name: 'GLAS-250', kind: 'product', sku: 'GLAS-250', valid_from: '2027-01-01',
  }).returning('id').executeTakeFirstOrThrow();
  await ctx.db.insertInto('pack_component').values([
    { organization_id: organizationId, pack_id: glass.id, name: 'Glas', material_code: '10000', milligrams: 210000, source: 'supplier_sheet', valid_from: '2027-01-01' },
    { organization_id: organizationId, pack_id: glass.id, name: 'Deckel', material_code: '50000', milligrams: 4000, source: 'supplier_sheet', valid_from: '2027-01-01' },
  ]).execute();
  const cup = await ctx.db.insertInto('pack').values({
    organization_id: organizationId, name: 'BECHER', kind: 'product', sku: 'BECHER', valid_from: '2027-01-01',
  }).returning('id').executeTakeFirstOrThrow();
  await ctx.db.insertInto('pack_component').values({
    organization_id: organizationId, pack_id: cup.id, name: 'Becher', material_code: '68000', milligrams: null, source: 'none', valid_from: '2027-01-01',
  }).execute();
  await ctx.db.insertInto('packaging_profile').values({
    organization_id: organizationId,
    default_shipping_pack_id: shipping.id,
  }).execute();
}
