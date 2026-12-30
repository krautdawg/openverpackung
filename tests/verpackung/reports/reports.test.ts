import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../../../src/server/policy.ts';
import { writeBooking } from '../../../src/server/verpackung/book.ts';
import { client, reset, setupOrganization, testApp, userWithRole } from '../../helpers.ts';

const ctx = await testApp();
afterAll(() => ctx.close());

const YEAR = 2027;
const FROM = '2027-01-01';
const TO = '2027-12-31';

let cookie: string;
let admin: ReturnType<typeof client>;
let actor: Actor;
let org: string;

beforeEach(async () => {
  await reset(ctx.db);
  const setup = await setupOrganization(ctx.app);
  cookie = setup.cookie;
  admin = client(ctx.app, { cookie });
  org = setup.me.organization.id;
  actor = { kind: 'user', id: setup.me.id, userId: setup.me.id, name: setup.me.name, organizationId: org, grants: [] };
});

async function system(operatorId = 'DE0000000000001', registration: string | null = 'BEISPIEL-NICHT-ECHT') {
  return ctx.db.insertInto('packaging_system').values({
    organization_id: org,
    operator_id: operatorId,
    registration_number: registration,
    valid_from: FROM,
  }).returning('id').executeTakeFirstOrThrow();
}

async function component(name: string, code: string, milligrams: number) {
  const pack = await ctx.db.insertInto('pack').values({
    organization_id: org,
    name,
    kind: 'product',
    valid_from: FROM,
  }).returning('id').executeTakeFirstOrThrow();
  return ctx.db.insertInto('pack_component').values({
    organization_id: org,
    pack_id: pack.id,
    name,
    material_code: code,
    milligrams,
    source: 'weighed',
    valid_from: FROM,
  }).returning('id').executeTakeFirstOrThrow();
}

async function piece(systemId: string | null, code: string, milligrams: number, count: number, name: string) {
  const part = await component(name, code, Math.abs(milligrams));
  await ctx.db.transaction().execute(async (tx) => {
    await writeBooking(tx, actor, {
      year: YEAR,
      systemId,
      materialCode: code,
      milligrams,
      sourceKind: 'piece',
      packComponentId: part.id,
      count,
    });
  });
  return part.id;
}

async function orderBooking(systemId: string, code: string, milligrams: number, country: string, financial: string) {
  const part = await component(`${code}-${country}-${financial}`, code, milligrams);
  const order = await ctx.db.insertInto('shop_order').values({
    organization_id: org,
    destination_country: country,
    financial_status: financial,
    ordered_on: '2027-06-01',
  }).returning('id').executeTakeFirstOrThrow();
  const line = await ctx.db.insertInto('order_line').values({
    organization_id: org,
    order_id: order.id,
    quantity: 1,
  }).returning('id').executeTakeFirstOrThrow();
  await ctx.db.transaction().execute(async (tx) => {
    await writeBooking(tx, actor, {
      year: YEAR,
      systemId,
      materialCode: code,
      milligrams,
      sourceKind: 'order_line',
      orderLineId: line.id,
      packComponentId: part.id,
    });
  });
  return { orderId: order.id, lineId: line.id };
}

function pdfText(raw: Buffer): string {
  const decoded = raw.toString('latin1').replace(/<([0-9A-Fa-f]+)>/g, (_m, hex: string) => Buffer.from(hex, 'hex').toString('latin1'));
  return decoded.replace(/ -?\d+(?:\.\d+)? /g, '');
}

function masses(xml: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const match of xml.matchAll(/<MaterialCode>(\d+)<\/MaterialCode><Mass>(-?\d+),(\d{3})<\/Mass>/g)) {
    out[match[1]!] = Number(`${match[2]}.${match[3]}`);
  }
  return out;
}

async function file(url: string, as = cookie) {
  const res = await ctx.app.inject({ method: 'GET', url: `/api/v1${url}`, headers: { cookie: as } });
  return { status: res.statusCode, headers: res.headers, raw: res.rawPayload };
}

async function blobs() {
  return ctx.db.selectFrom('report_blob').select(['id', 'kind', 'body']).execute();
}

const period = { periodFrom: FROM, periodTo: TO };

describe('reports', () => {
  it('freezes the worked example and does not change that file when a later booking arrives', async () => {
    const sys = await system();
    await piece(sys.id, '10000', 630_000, 3, 'Glas');
    await piece(sys.id, '20000', 360_000, 2, 'Papier');
    await piece(sys.id, '50000', 6_000, 2, 'Klebeband');
    await piece(sys.id, '50000', 12_000, 3, 'Deckel');
    await piece(sys.id, '68000', 12_500, 1, 'Karton');
    await piece(sys.id, '80000', 400, 1, 'Plus');
    await piece(sys.id, '80000', -400, 1, 'Minus');
    await piece(null, '70000', 1_000, 1, 'Ohne System');
    const abroad = await orderBooking(sys.id, '10000', 9_000_000, 'FR', 'paid');
    const refunded = await orderBooking(sys.id, '20000', 5_000_000, 'DE', 'refunded');
    const openRefund = await orderBooking(sys.id, '30000', 4_000_000, 'DE', 'paid');
    const unclear = await orderBooking(sys.id, '40000', 3_000_000, 'DE', 'paid');
    await ctx.db.insertInto('open_point').values([
      { organization_id: org, kind: 'refund', status: 'open', blocks_export: false, order_id: openRefund.orderId, order_line_id: openRefund.lineId },
      { organization_id: org, kind: 'year_unclear', status: 'open', blocks_export: false, order_id: unclear.orderId, order_line_id: unclear.lineId },
    ]).execute();
    const cupPack = await ctx.db.insertInto('pack').values({ organization_id: org, name: 'Becher', kind: 'product', valid_from: FROM }).returning('id').executeTakeFirstOrThrow();
    await ctx.db.insertInto('pack_component').values({
      organization_id: org,
      pack_id: cupPack.id,
      name: 'Becher',
      material_code: '30000',
      milligrams: null,
      source: 'none',
      valid_from: FROM,
    }).execute();
    expect(abroad.orderId).toBeTruthy();
    expect(refunded.orderId).toBeTruthy();

    const early = await admin.get(`/reports/${crypto.randomUUID()}/xml`);
    expect(early.status).toBe(404);
    const draft = await admin.post('/reports', { typeCode: 'HJM1', ...period, systemId: sys.id });
    expect(draft.status).toBe(201);
    expect(draft.body.lines.map((line: { materialCode: string; massText: string }) => [line.materialCode, line.massText])).toEqual([
      ['10000', '0,630'],
      ['20000', '0,360'],
      ['50000', '0,018'],
      ['68000', '0,013'],
      ['70000', '0,001'],
    ]);
    expect(draft.body.registrationNumber).toBe('BEISPIEL-NICHT-ECHT');
    expect(draft.body.operatorId).toBe('DE0000000000001');
    expect(await blobs()).toHaveLength(0);

    const unconfirmed = await file(`/reports/${draft.body.id}/xml`);
    expect(unconfirmed.status).toBe(403);
    expect(unconfirmed.raw.toString()).toContain('not-confirmed');
    expect(await blobs()).toHaveLength(0);

    const silent = await admin.post(`/reports/${draft.body.id}/confirm`, {});
    expect(silent.status).toBe(409);
    expect(silent.body.type).toMatch(/acknowledge-required$/);
    expect(await blobs()).toHaveLength(0);

    const issued = await admin.post(`/reports/${draft.body.id}/confirm`, { effect: 'replaces' });
    expect(issued.status).toBe(200);
    expect(issued.body.status).toBe('exported');
    expect(issued.body.filesSame).toBe(true);
    expect(JSON.stringify(issued.body)).not.toMatch(/https?:\/\//);

    const xml = await file(`/reports/${draft.body.id}/xml`);
    expect(xml.status).toBe(200);
    expect(xml.headers['content-type']).toContain('application/xml');
    expect(xml.headers['cache-control']).toBe('private, no-store');
    expect([...xml.raw.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const text = xml.raw.subarray(3).toString('utf8');
    expect(text).toContain('<VersionNoInterface>1.0</VersionNoInterface>');
    expect(text).toContain('<PackagingTypeCode>V</PackagingTypeCode>');
    expect(text).toContain('<TypeOfReportCode>HJM1</TypeOfReportCode>');
    expect(text).not.toContain('BEISPIEL-NICHT-ECHT');
    expect(text).not.toContain('Registrierung');
    expect(masses(text)).toEqual({ 10000: 0.63, 20000: 0.36, 50000: 0.018, 68000: 0.013, 70000: 0.001 });
    expect(text).not.toMatch(/<Mass>0,000<\/Mass>/);

    const sheet = await file(`/reports/${draft.body.id}/sheet`);
    expect(sheet.status).toBe(200);
    expect(sheet.headers['content-type']).toContain('application/pdf');
    const pdf = pdfText(sheet.raw);
    expect(pdf).toContain('0,630');
    expect(pdf).toContain('0,018');
    expect(pdf).toContain('0,013');
    expect(pdf).toContain('BEISPIEL-NICHT-ECHT');
    expect(pdf).toContain('DE0000000000001');

    await piece(sys.id, '10000', 210_000, 1, 'Spaeter');
    const again = await file(`/reports/${draft.body.id}/xml`);
    expect(Buffer.compare(again.raw, xml.raw)).toBe(0);
    const replay = await admin.post(`/reports/${draft.body.id}/confirm`, { effect: 'replaces' });
    expect(replay.status).toBe(200);
    const afterReplay = await file(`/reports/${draft.body.id}/xml`);
    expect(Buffer.compare(afterReplay.raw, xml.raw)).toBe(0);

    const supplement = await admin.post('/reports', { typeCode: 'HNM1', ...period, systemId: sys.id });
    expect(supplement.status).toBe(201);
    expect(supplement.body.effect).toBe('adds');
    expect(supplement.body.lines).toEqual([expect.objectContaining({ materialCode: '10000', massText: '0,210' })]);
    const added = await admin.post(`/reports/${supplement.body.id}/confirm`, { effect: 'adds' });
    expect(added.status).toBe(200);
    const extra = await file(`/reports/${supplement.body.id}/xml`);
    expect(masses(extra.raw.subarray(3).toString('utf8'))).toEqual({ 10000: 0.21 });
    expect(Buffer.compare((await file(`/reports/${draft.body.id}/xml`)).raw, xml.raw)).toBe(0);
  });

  it('refuses a supplement with nothing to add, a typed mismatch, a second system, and a 2027 code of 60000', async () => {
    const sys = await system();
    await piece(sys.id, '50000', 18_000, 1, 'Kunststoff');
    const none = await admin.post('/reports', { typeCode: 'HNM1', ...period, systemId: sys.id });
    expect(none.status).toBe(409);
    expect(none.body.type).toMatch(/nothing-to-add$/);
    expect(await ctx.db.selectFrom('report').select('id').execute()).toHaveLength(0);

    await ctx.db.insertInto('typed_quantity').values({
      organization_id: org,
      system_id: sys.id,
      year: YEAR,
      material_code: '50000',
      mass_text: '0,020',
    }).execute();
    const mismatch = await admin.post('/reports', { typeCode: 'HJM1', ...period, systemId: sys.id });
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.type).toMatch(/quantity-mismatch$/);
    expect(mismatch.body.detail).toContain('0,002');
    expect(mismatch.body.detail).toContain('0,020');
    expect(mismatch.body.detail).toContain('0,018');
    expect(await blobs()).toHaveLength(0);
    expect(await ctx.db.selectFrom('report').select('id').execute()).toHaveLength(0);
    await ctx.db.deleteFrom('typed_quantity').execute();

    await ctx.db.insertInto('open_point').values({
      organization_id: org,
      kind: 'refund',
      status: 'open',
      blocks_export: true,
      year: YEAR,
      system_id: sys.id,
    }).execute();
    const closed = await admin.post('/reports', { typeCode: 'HJM1', ...period, systemId: sys.id });
    expect(closed.status).toBe(409);
    expect(closed.body.type).toMatch(/files-closed$/);
    expect(await blobs()).toHaveLength(0);
    await ctx.db.deleteFrom('open_point').execute();

    await system('DE0000000000002', null);
    await ctx.db.insertInto('booking').values({
      organization_id: org,
      year: YEAR,
      system_id: null,
      material_code: '10000',
      milligrams: 1_000,
      source_kind: 'piece',
      pack_component_id: (await component('Lose', '10000', 1_000)).id,
      count: 1,
    }).execute();
    const second = await admin.post('/reports', { typeCode: 'HJM1', ...period, systemId: sys.id });
    expect(second.status).toBe(409);
    expect(second.body.type).toMatch(/second-system$/);

    await ctx.db.deleteFrom('booking').where('system_id', 'is', null).execute();
    await ctx.db.deleteFrom('packaging_system').where('operator_id', '=', 'DE0000000000002').execute();
    const bad = await component('Alt', '60000', 1_000);
    await ctx.db.insertInto('booking').values({
      organization_id: org,
      year: YEAR,
      system_id: sys.id,
      material_code: '60000',
      milligrams: 1_000,
      source_kind: 'piece',
      pack_component_id: bad.id,
      count: 1,
    }).execute();
    const rejected = await admin.post('/reports', { typeCode: 'HJM1', ...period, systemId: sys.id });
    expect(rejected.status).toBe(422);
    expect(rejected.body.type).toMatch(/code-not-for-year$/);
    expect(await ctx.db.selectFrom('report').select('id').execute()).toHaveLength(0);
  });

  it('keeps HAM1 as the stored sum and does not write HMM1', async () => {
    const sys = await system();
    await piece(sys.id, '10000', 630_000, 3, 'Glas');
    const ham = await admin.post('/reports', { typeCode: 'HAM1', ...period, systemId: sys.id });
    expect(ham.status).toBe(201);
    expect(ham.body.lines[0].massText).toBe('0,630');
    const issued = await admin.post(`/reports/${ham.body.id}/confirm`, { effect: 'replaces' });
    expect(issued.status).toBe(200);
    const xml = (await file(`/reports/${ham.body.id}/xml`)).raw.subarray(3).toString('utf8');
    expect(xml).toContain('<TypeOfReportCode>HAM1</TypeOfReportCode>');
    expect(xml).toContain('<Mass>0,630</Mass>');
    expect(xml).not.toContain('-0,630');

    const hmm = await admin.post('/reports', { typeCode: 'HMM1', ...period, systemId: sys.id });
    expect(hmm.status).toBe(422);
    expect(hmm.body.type).toMatch(/not-in-version-1$/);
    expect(hmm.body.title).not.toMatch(/lehnt|rejects/i);
    expect(hmm.body.detail).toContain('Schema gültig');
  });

  it('refuses an agent, a stale confirmation and a reader write, and still lets a reader read the issued file', async () => {
    const sys = await system();
    await piece(sys.id, '10000', 630_000, 3, 'Glas');
    const draft = await admin.post('/reports', { typeCode: 'HPM1', ...period, systemId: sys.id });
    const token = (await admin.post('/personal-tokens', { name: 'Claude', access: 'write' })).body.token as string;
    const agent = client(ctx.app, { token });
    const refused = await agent.post(`/reports/${draft.body.id}/confirm`, { effect: 'replaces' });
    expect(refused.status).toBe(403);
    expect(refused.body.type).toMatch(/person-required$/);
    const agentFile = await ctx.app.inject({ method: 'GET', url: `/api/v1/reports/${draft.body.id}/xml`, headers: { authorization: `Bearer ${token}` } });
    expect(agentFile.statusCode).toBe(403);
    expect(await blobs()).toHaveLength(0);

    await ctx.db.updateTable('session').set({ mfa_at: new Date(Date.now() - 11 * 60_000) }).where('user_id', '=', actor.userId).execute();
    const stale = await admin.post(`/reports/${draft.body.id}/confirm`, { effect: 'replaces' });
    expect(stale.status).toBe(403);
    expect(stale.body.type).toMatch(/step-up-required$/);
    expect(await blobs()).toHaveLength(0);

    await ctx.db.updateTable('session').set({ mfa_at: new Date() }).where('user_id', '=', actor.userId).execute();
    expect((await admin.post(`/reports/${draft.body.id}/confirm`, { effect: 'replaces' })).status).toBe(200);
    const readerCookie = await userWithRole(ctx.app, cookie, 'Lesezugriff');
    const reader = client(ctx.app, { cookie: readerCookie });
    expect((await reader.post('/reports', { typeCode: 'HJM1', ...period, systemId: sys.id })).status).toBe(403);
    const readerXml = await file(`/reports/${draft.body.id}/xml`, readerCookie);
    expect(readerXml.status).toBe(200);
    expect(readerXml.raw.subarray(0, 3)).toEqual(Buffer.from([0xef, 0xbb, 0xbf]));
  });

  it('writes neither file when registration numbers disagree, including on confirm', async () => {
    const sys = await system();
    await piece(sys.id, '10000', 630_000, 3, 'Glas');
    const draft = await admin.post('/reports', { typeCode: 'HJM1', ...period, systemId: sys.id });
    expect(draft.status).toBe(201);
    await ctx.db.insertInto('packaging_profile').values({
      organization_id: org,
      lucid_registration_number: 'ANDERS-ALS-DAS-SYSTEM',
    }).execute();
    const confirmed = await admin.post(`/reports/${draft.body.id}/confirm`, { effect: 'replaces' });
    expect(confirmed.status).toBe(409);
    expect(confirmed.body.type).toMatch(/registration-disagreement$/);
    expect(await blobs()).toHaveLength(0);
    expect((await admin.post('/reports', { typeCode: 'HAM1', ...period, systemId: sys.id })).status).toBe(409);
  });

  it('keeps a cancelled, canceled or voided German order out of both files and keeps a partial refund', async () => {
    const sys = await system();
    await orderBooking(sys.id, '10000', 210_000, 'DE', 'paid');
    await orderBooking(sys.id, '20000', 180_000, 'DE', 'partially_refunded');
    await orderBooking(sys.id, '30000', 30_000, 'DE', 'cancelled');
    await orderBooking(sys.id, '40000', 40_000, 'DE', 'canceled');
    await orderBooking(sys.id, '50000', 50_000, 'DE', 'voided');
    await orderBooking(sys.id, '80000', 80_000, 'DE', 'refunded');
    const draft = await admin.post('/reports', { typeCode: 'HJM1', ...period, systemId: sys.id });
    expect(draft.status).toBe(201);
    expect(draft.body.lines.map((line: { materialCode: string }) => line.materialCode)).toEqual(['10000', '20000']);
    const issued = await admin.post(`/reports/${draft.body.id}/confirm`, { effect: 'replaces' });
    expect(issued.status).toBe(200);
    const xml = await file(`/reports/${draft.body.id}/xml`);
    const sheet = await file(`/reports/${draft.body.id}/sheet`);
    expect(xml.status).toBe(200);
    expect(sheet.status).toBe(200);
    const xmlText = xml.raw.toString('utf8');
    const sheetText = pdfText(sheet.raw);
    for (const figure of ['0,210', '0,180']) {
      expect(xmlText).toContain(figure);
      expect(sheetText).toContain(figure);
    }
    for (const figure of ['0,030', '0,040', '0,050', '0,080']) {
      expect(xmlText).not.toContain(figure);
      expect(sheetText).not.toContain(figure);
    }
  });
});
