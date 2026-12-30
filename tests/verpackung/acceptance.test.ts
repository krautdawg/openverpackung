import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { client, reset, setupOrganization, testApp } from '../helpers.ts';

const ctx = {} as Awaited<ReturnType<typeof testApp>>;
beforeAll(async () => { Object.assign(ctx, await testApp()); });
beforeEach(() => reset(ctx.db));
afterAll(() => ctx.close());

const YEAR = { periodFrom: '2027-01-01', periodTo: '2027-12-31' };

async function workedExample() {
  const { cookie, me } = await setupOrganization(ctx.app);
  const api = client(ctx.app, { cookie });
  const carton = await api.post('/packs', { name: 'KARTON-S', kind: 'shipping', sku: 'KARTON-S', validFrom: '2027-01-01' });
  expect(carton.status).toBe(201);
  expect((await api.post(`/packs/${carton.body.id}/components`, { name: 'Karton', materialCode: '20000', milligrams: 180000, source: 'weighed', validFrom: '2027-01-01' })).status).toBe(201);
  expect((await api.post(`/packs/${carton.body.id}/components`, { name: 'Klebeband', materialCode: '50000', milligrams: 3000, source: 'weighed', validFrom: '2027-01-01' })).status).toBe(201);
  const glass = await api.post('/packs', { name: 'GLAS-250', kind: 'product', sku: 'GLAS-250', validFrom: '2027-01-01' });
  expect((await api.post(`/packs/${glass.body.id}/components`, { name: 'Glas', materialCode: '10000', milligrams: 210000, source: 'supplier_sheet', validFrom: '2027-01-01' })).status).toBe(201);
  expect((await api.post(`/packs/${glass.body.id}/components`, { name: 'Deckel', materialCode: '50000', milligrams: 4000, source: 'supplier_sheet', validFrom: '2027-01-01' })).status).toBe(201);
  const cup = await api.post('/packs', { name: 'Becher', kind: 'product', sku: 'BECHER', validFrom: '2027-01-01' });
  const weighed = await api.post(`/packs/${cup.body.id}/components`, { name: 'Becher', materialCode: '68000', milligrams: 12500, source: 'weighed', validFrom: '2027-01-01' });
  expect(weighed.status).toBe(201);
  expect((await api.put('/packaging/profile', {
    producerStatus: 'unknown',
    manufacturerStatus: 'unknown',
    lucidRegistrationNumber: 'BEISPIEL-NICHT-ECHT',
    servicePackOnly: false,
    defaultShippingPackId: carton.body.id,
    previousYearMassMg: 1_000_000_000,
  })).status).toBe(200);
  const system = await api.post('/packaging/systems', { operatorId: 'DE0000000000001', registrationNumber: 'BEISPIEL-NICHT-ECHT', validFrom: '2027-01-01' });
  expect(system.status).toBe(201);
  const orders = [
    { externalNumber: '#1001', orderedOn: '2027-03-02', destinationCountry: 'DE', financialStatus: 'paid', lines: [{ sku: 'GLAS-250', quantity: 2 }, { sku: 'BECHER', quantity: 1 }] },
    { externalNumber: '#1002', orderedOn: '2027-03-04', destinationCountry: 'FR', financialStatus: 'paid', lines: [{ sku: 'GLAS-250', quantity: 1 }] },
    { externalNumber: '#1003', orderedOn: '2027-03-05', destinationCountry: 'DE', financialStatus: 'paid', lines: [{ sku: 'GLAS-250', quantity: 1 }] },
    { externalNumber: '#1004', orderedOn: '2027-03-06', destinationCountry: 'DE', financialStatus: 'refunded', lines: [{ sku: 'GLAS-250', quantity: 1 }] },
  ];
  for (const order of orders) expect((await api.post('/orders', order)).status).toBe(201);
  return { cookie, api, organizationId: me.organization.id, cupId: cup.body.id, systemId: system.body.id };
}

describe('worked example', () => {
  it('writes 0,630, 0,360, 0,018 and 0,013 and does not say the file was filed', async () => {
    const { cookie, api } = await workedExample();
    const year = await api.get('/bookings?year=2027');
    expect(year.status).toBe(200);
    const sums = year.body.groups.flatMap((group: { sums: { materialCode: string; massText: string; milligramsRaw: number }[] }) => group.sums);
    expect(sums).toEqual(expect.arrayContaining([
      expect.objectContaining({ materialCode: '10000', massText: '0,630' }),
      expect.objectContaining({ materialCode: '20000', massText: '0,360' }),
      expect.objectContaining({ materialCode: '50000', massText: '0,018' }),
      expect.objectContaining({ materialCode: '68000', massText: '0,013', milligramsRaw: 12500 }),
    ]));
    const draft = await api.post('/reports', { typeCode: 'HJM1', ...YEAR, systemId: (await api.get('/packaging/systems')).body.items[0].id });
    expect(draft.status).toBe(201);
    expect(draft.body.lines.map((line: { materialCode: string; massText: string }) => [line.materialCode, line.massText])).toEqual([
      ['10000', '0,630'],
      ['20000', '0,360'],
      ['50000', '0,018'],
      ['68000', '0,013'],
    ]);
    expect(draft.body.lines.map((line: { materialCode: string }) => line.materialCode)).not.toContain('60000');
    expect(draft.body.typeCode).toBe('HJM1');
    const confirmed = await api.post(`/reports/${draft.body.id}/confirm`, { effect: 'replaces' });
    expect(confirmed.status).toBe(200);
    const xml = await ctx.app.inject({ method: 'GET', url: `/api/v1/reports/${draft.body.id}/xml`, headers: { cookie } });
    expect(xml.statusCode).toBe(200);
    expect(xml.rawPayload.subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
    const text = xml.rawPayload.toString('utf8');
    expect(text).not.toContain('BEISPIEL-NICHT-ECHT');
    expect([...text.matchAll(/<Mass>([^<]+)<\/Mass>/g)].map((m) => m[1])).toEqual(['0,630', '0,360', '0,018', '0,013']);
    const sheet = await ctx.app.inject({ method: 'GET', url: `/api/v1/reports/${draft.body.id}/sheet`, headers: { cookie } });
    expect(sheet.statusCode).toBe(200);
    const raw = sheet.rawPayload.toString('latin1');
    const pdf = raw + [...raw.matchAll(/<([0-9A-Fa-f]+)>/g)].map((m) => Buffer.from(m[1]!, 'hex').toString('latin1')).join('');
    for (const figure of ['0,630', '0,360', '0,018', '0,013', 'BEISPIEL-NICHT-ECHT']) expect(pdf).toContain(figure);
    expect(pdf).toContain('nicht zum Einreichen');
    expect(pdf).not.toMatch(/wurde eingereicht|filed|hochgeladen/);
    expect(pdf).not.toContain('0,000');
  });

  it('keeps an unweighed cup out of the file and does not treat a partial refund as a refund', async () => {
    const { cookie, me } = await setupOrganization(ctx.app);
    const api = client(ctx.app, { cookie });
    const carton = await api.post('/packs', { name: 'KARTON-S', kind: 'shipping', sku: 'KARTON-S', validFrom: '2027-01-01' });
    await api.post(`/packs/${carton.body.id}/components`, { name: 'Karton', materialCode: '20000', milligrams: 180000, source: 'weighed', validFrom: '2027-01-01' });
    const glass = await api.post('/packs', { name: 'GLAS-250', kind: 'product', sku: 'GLAS-250', validFrom: '2027-01-01' });
    await api.post(`/packs/${glass.body.id}/components`, { name: 'Glas', materialCode: '10000', milligrams: 210000, source: 'supplier_sheet', validFrom: '2027-01-01' });
    const cup = await api.post('/packs', { name: 'Becher', kind: 'product', sku: 'BECHER', validFrom: '2027-01-01' });
    await api.post(`/packs/${cup.body.id}/components`, { name: 'Becher', materialCode: '68000', milligrams: null, source: 'none', validFrom: '2027-01-01' });
    await api.put('/packaging/profile', { producerStatus: 'unknown', manufacturerStatus: 'unknown', lucidRegistrationNumber: null, servicePackOnly: false, defaultShippingPackId: carton.body.id });
    const system = await api.post('/packaging/systems', { operatorId: 'DE0000000000001', validFrom: '2027-01-01' });
    expect((await api.post('/orders', { externalNumber: '#1001', orderedOn: '2027-03-02', destinationCountry: 'DE', financialStatus: 'paid', lines: [{ sku: 'BECHER', quantity: 1 }] })).status).toBe(201);
    expect((await api.post('/orders', { externalNumber: '#1005', orderedOn: '2027-03-07', destinationCountry: 'DE', financialStatus: 'partially_refunded', lines: [{ sku: 'GLAS-250', quantity: 1 }] })).status).toBe(201);
    const draft = await api.post('/reports', { typeCode: 'HJM1', ...YEAR, systemId: system.body.id });
    expect(draft.status).toBe(201);
    expect(draft.body.lines.map((line: { materialCode: string }) => line.materialCode)).not.toContain('68000');
    expect(draft.body.lines).toEqual(expect.arrayContaining([expect.objectContaining({ materialCode: '10000', massText: '0,210' })]));
    const open = await api.get('/open-points?status=open&year=2027');
    expect(open.body.items).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'missing_weight' })]));
    const rejected = await api.post(`/packs/${glass.body.id}/components`, { name: 'Alt', materialCode: '60000', milligrams: 1000, source: 'weighed', validFrom: '2027-01-01' });
    expect(rejected.status).toBe(422);
    expect(me.organization.id).toBeTruthy();
  });
});
