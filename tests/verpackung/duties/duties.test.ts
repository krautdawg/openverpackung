import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { GLASS_THRESHOLD_MG, OTHER_THRESHOLD_MG, PAPER_THRESHOLD_MG, TEN_TONNES_MG } from '../../../src/shared/verpackung/duties.ts';
import { client, setupOrganization, testApp, userWithRole } from '../../helpers.ts';

const ctx = await testApp();
afterAll(() => ctx.close());

let cookie = '';
let org = '';

beforeEach(async () => {
  const { reset } = await import('../../helpers.ts');
  await reset(ctx.db);
  const setup = await setupOrganization(ctx.app);
  cookie = setup.cookie;
  org = setup.me.organization.id as string;
});

const api = () => client(ctx.app, { cookie });

function forbidden(body: unknown) {
  const text = JSON.stringify(body);
  expect(text).not.toMatch(/keine Pflicht/i);
  expect(text).not.toMatch(/no duty/i);
  expect(text).not.toMatch(/14 Tage|14 days/);
  expect(text).not.toContain('2026-09-12');
  expect(text).not.toContain('2026-11-12');
  expect(text).not.toContain('HMM1');
  expect(text).not.toMatch(/PPWR-konform|LUCID-geprüft/);
}

async function book(year: number, code: string, milligrams: number) {
  const pack = await ctx.db.insertInto('pack').values({ organization_id: org, name: `Pack ${code}`, kind: 'product', valid_from: `${year}-01-01` }).returning('id').executeTakeFirstOrThrow();
  const component = await ctx.db
    .insertInto('pack_component')
    .values({ organization_id: org, pack_id: pack.id, name: code, material_code: code, milligrams, source: 'supplier_sheet', valid_from: `${year}-01-01` })
    .returning('id')
    .executeTakeFirstOrThrow();
  await ctx.db.insertInto('booking').values({ organization_id: org, year, material_code: code, milligrams, source_kind: 'piece', pack_component_id: component.id, count: 1 }).execute();
  return pack.id;
}

describe('GET /duties', () => {
  it('stays unclear when last year is missing and does not take the small path', async () => {
    const res = await api().get('/duties');
    expect(res.status).toBe(200);
    expect(res.body.timing).toBe('unclear');
    expect(res.body.yearEndDue).toBeNull();
    expect(res.body.saysNoDuty).toBe(false);
    expect(res.body.mirror).toBeNull();
    expect(res.body.volume.certifies).toBe(false);
    expect(res.body.volume.files).toBe(false);
    expect(res.body.portal.yearEndLastDay).toBe(`${res.body.today.slice(0, 4)}-06-01`);
    expect(res.body.portal.yearEndPassed).toBe(res.body.today > res.body.portal.yearEndLastDay);
    expect(res.body.portal.transitionalDeadlinesShown).toBe(false);
    expect(res.body.initialPlan.intraYearTypeCode).toBeNull();
    forbidden(res.body);
  });

  it('shows one year-end report on 1 June when last year is under 10 tonnes', async () => {
    const saved = await api().put('/duties/previous-year', { massMg: 1_000_000_000 });
    expect(saved.status).toBe(200);
    expect(saved.body.timing).toBe('year-end');
    expect(saved.body.previousYearTonnesText).toBe('1,000');
    expect(saved.body.yearEndDue).toBe(`${Number(saved.body.today.slice(0, 4)) + 1}-06-01`);
    forbidden(saved.body);
  });

  it('mirrors each recorded system report at exactly 10 tonnes and invents no day count', async () => {
    const system = await ctx.db.insertInto('packaging_system').values({ organization_id: org, operator_id: 'DE0000000000001', valid_from: '2025-01-01' }).returning('id').executeTakeFirstOrThrow();
    await ctx.db.insertInto('report').values({
      organization_id: org,
      year: 2025,
      type_code: 'HJM1',
      period_from: '2025-01-01',
      period_to: '2025-12-31',
      system_id: system.id,
      status: 'exported',
    }).execute();
    const before = await ctx.db.selectFrom('report').select((eb) => eb.fn.countAll<number>().as('n')).executeTakeFirstOrThrow();
    const saved = await api().put('/duties/previous-year', { massMg: TEN_TONNES_MG });
    expect(saved.body.timing).toBe('mirror');
    expect(saved.body.yearEndDue).toBeNull();
    expect(saved.body.mirror.dayCount).toBeNull();
    expect(saved.body.mirror.reports).toEqual([expect.objectContaining({ typeCode: 'HJM1', operatorId: 'DE0000000000001' })]);
    const after = await ctx.db.selectFrom('report').select((eb) => eb.fn.countAll<number>().as('n')).executeTakeFirstOrThrow();
    expect(Number(after.n)).toBe(Number(before.n));
    forbidden(saved.body);
  });

  it('shows a passed 31 December for an initial plan of the running year and writes no type code', async () => {
    const res = await api().get('/duties?planYear=2026');
    expect(res.status).toBe(200);
    expect(res.body.initialPlan).toMatchObject({ year: 2026, acceptedUntil: '2025-12-31', intraYearTypeCode: null });
    expect(res.body.initialPlan.passed).toBe(res.body.today > '2025-12-31');
    const reports = await ctx.db.selectFrom('report').select('id').execute();
    expect(reports).toEqual([]);
  });

  it('marks exactly 80 tonnes of glass as reached and does not offer a filing', async () => {
    const year = new Date().getFullYear() - 1;
    await book(year, '10000', GLASS_THRESHOLD_MG);
    const res = await api().get('/duties');
    expect(res.body.volume.glass.reached).toBe(true);
    expect(res.body.volume.glass.tonnesText).toBe('80,000');
    expect(res.body.volume.anyReached).toBe(true);
    expect(res.body.volume.certifies).toBe(false);
    expect(res.body.volume.files).toBe(false);
    expect(res.body.volume.namedDate).toMatch(/-05-15$/);
  });

  it('reaches the declaration when only paper is exactly 50 tonnes', async () => {
    const year = new Date().getFullYear() - 1;
    await book(year, '20000', PAPER_THRESHOLD_MG);
    const res = await api().get('/duties');
    expect(res.body.volume.paper.reached).toBe(true);
    expect(res.body.volume.glass.reached).toBe(false);
    expect(res.body.volume.anyReached).toBe(true);
  });

  it('reaches one other material at exactly 30 tonnes', async () => {
    const year = new Date().getFullYear() - 1;
    await book(year, '50000', OTHER_THRESHOLD_MG);
    const res = await api().get('/duties');
    expect(res.body.volume.other).toEqual([expect.objectContaining({ materialCode: '50000', reached: true })]);
    expect(res.body.volume.anyReached).toBe(true);
  });

  it('lets a reader look and not save', async () => {
    const reader = await userWithRole(ctx.app, cookie, 'Lesezugriff');
    const read = client(ctx.app, { cookie: reader });
    expect((await read.get('/duties')).status).toBe(200);
    expect((await read.put('/duties/previous-year', { massMg: 0 })).status).toBe(403);
  });
});

describe('folder', () => {
  async function upload(name: string, query = '') {
    return ctx.app.inject({
      method: 'POST',
      url: `/api/v1/files${query}`,
      headers: { cookie, 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(name), 'x-file-type': 'application/pdf' },
      payload: Buffer.from(`%PDF-1 ${name}`),
    });
  }

  it('holds a supplier sheet on the pack as a voucher and does not generate a declaration', async () => {
    const packId = await book(2024, '10000', 210_000);
    const file = await upload('Lieferant.pdf');
    expect(file.statusCode).toBe(201);
    const attached = await api().post(`/packs/${packId}/files`, { fileId: file.json().id, year: 2024, reusable: null });
    expect(attached.status).toBe(201);
    expect(attached.body).toMatchObject({
      retainUntil: '2034-12-31',
      retentionClass: 'voucher',
      bookingYear: 2024,
      generatesDeclaration: false,
      saysConforms: false,
    });
    const row = await ctx.db.selectFrom('file').select(['retention_class', 'retain_until', 'person_id']).where('id', '=', file.json().id).executeTakeFirstOrThrow();
    expect(row.retention_class).toBe('voucher');
    expect(row.retain_until).toBe('2034-12-31');
    expect(row.person_id).toBeNull();
    const listed = await api().get('/folder');
    expect(listed.body.generatesDeclaration).toBe(false);
    expect(listed.body.saysConforms).toBe(false);
    expect(listed.body.packs.find((p: { id: string }) => p.id === packId).files).toEqual([
      expect.objectContaining({ name: 'Lieferant.pdf', retainUntil: '2034-12-31', bookingYear: 2024 }),
    ]);
  });

  it('keeps five years only when the producer is recorded and reuse is recorded as no', async () => {
    await api().put('/duties/previous-year', { massMg: 0 });
    await ctx.db.updateTable('packaging_profile').set({ producer_status: 'recorded_yes' }).where('organization_id', '=', org).execute();
    const packId = await book(2024, '20000', 180_000);
    const file = await upload('Erklaerung.pdf');
    const attached = await api().post(`/packs/${packId}/files`, { fileId: file.json().id, year: 2024, reusable: false });
    expect(attached.body.retainUntil).toBe('2029-12-31');
    const unclear = await upload('Unklar.pdf');
    const held = await api().post(`/packs/${packId}/files`, { fileId: unclear.json().id, year: 2024, reusable: null });
    expect(held.body.retainUntil).toBe('2034-12-31');
    const listed = await api().get('/folder');
    expect(listed.body.producerRecorded).toBe(true);
  });

  it('does not shorten a later retention date', async () => {
    const packId = await book(2024, '50000', 3_000);
    const file = await upload('Alt.pdf');
    await ctx.db.updateTable('file').set({ retain_until: '2040-12-31' }).where('id', '=', file.json().id).execute();
    const attached = await api().post(`/packs/${packId}/files`, { fileId: file.json().id, year: 2024 });
    expect(attached.body.retainUntil).toBe('2040-12-31');
  });

  it('refuses to generate a declaration and points at the folder', async () => {
    const packId = await book(2024, '10000', 1_000);
    const before = await ctx.db.selectFrom('pack_file').select('id').execute();
    const res = await api().post(`/packs/${packId}/files`, { generateDeclaration: true });
    expect(res.status).toBe(409);
    expect(res.body.type).toContain('not-generated');
    expect(res.body.title).toContain('keine Konformitätserklärung');
    expect(res.body.detail).toContain('Ordner');
    expect(res.body.detail).toContain('nicht');
    const after = await ctx.db.selectFrom('pack_file').select('id').execute();
    expect(after).toEqual(before);
  });

  it('refuses a file that belongs to a person', async () => {
    const packId = await book(2024, '10000', 1_000);
    const person = (await api().post('/persons', { lastName: 'Anders' })).body.id as string;
    const file = await upload('Person.pdf', `?personId=${person}`);
    expect(file.statusCode).toBe(201);
    const res = await api().post(`/packs/${packId}/files`, { fileId: file.json().id, year: 2024 });
    expect(res.status).toBe(409);
    expect(res.body.type).toContain('person-file');
  });

  it('needs an idempotency key and write access', async () => {
    const packId = await book(2024, '10000', 1_000);
    const file = await upload('Ohne.pdf');
    const missing = await ctx.app.inject({
      method: 'POST',
      url: `/api/v1/packs/${packId}/files`,
      headers: { cookie, 'content-type': 'application/json' },
      payload: { fileId: file.json().id },
    });
    expect(missing.statusCode).toBe(400);
    const reader = await userWithRole(ctx.app, cookie, 'Lesezugriff', 'lesen-ordner@example.org');
    const denied = await client(ctx.app, { cookie: reader }).post(`/packs/${packId}/files`, { fileId: file.json().id });
    expect(denied.status).toBe(403);
    expect(randomUUID()).toHaveLength(36);
  });
});
