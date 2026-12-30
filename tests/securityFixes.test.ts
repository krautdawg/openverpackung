import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { config } from '../src/server/config.ts';
import type { Db } from '../src/server/db.ts';
import { isPersonalColumn } from '../src/server/verpackung/import/drop.ts';
import { client, reset, setupOrganization, testApp, userWithRole } from './helpers.ts';

const ctx = await testApp();
afterAll(() => ctx.close());

beforeEach(() => reset(ctx.db));

const SECRET = {
  mail: 'bypass-mail@customer.example',
  phone: '01719998877',
  splitMail: 'split-mail@customer.example',
  splitPhone: '01710001122',
  plainMail: 'ada@customer.example',
  plainName: 'Ada Kundin',
  street: 'Hauptstrasse 9',
};

async function textHits(db: Db, needles: string[]) {
  const cols = await sql<{ table_name: string; column_name: string }>`
    select table_name, column_name
    from information_schema.columns
    where table_schema = 'public'
      and data_type in ('text', 'character varying', 'json', 'jsonb')
      and table_name ~ '^[a-z0-9_]+$'
      and column_name ~ '^[a-z0-9_]+$'
  `.execute(db);
  const pattern = needles.map((needle) => needle.replace(/[.+*?^$(){}|[\]\\]/g, '\\$&')).join('|');
  const hits: string[] = [];
  for (const col of cols.rows) {
    const found = await sql<{ value: string }>`
      select ${sql.raw(`"${col.column_name}"`)}::text as value
      from ${sql.raw(`"${col.table_name}"`)}
      where ${sql.raw(`"${col.column_name}"`)}::text ~* ${pattern}
      limit 5
    `.execute(db);
    for (const row of found.rows) {
      for (const needle of needles) {
        if (row.value.toLowerCase().includes(needle.toLowerCase())) hits.push(`${col.table_name}.${col.column_name}:${needle}`);
      }
    }
  }
  return hits;
}

describe('proved security findings', () => {
  it('drops e_mail and Handy even when a mapping points them at sku and status', async () => {
    expect(isPersonalColumn('Name')).toBe(false);
    expect(isPersonalColumn('e_mail')).toBe(true);
    expect(isPersonalColumn('Handy')).toBe(true);
    expect(isPersonalColumn('em_ail')).toBe(true);
    expect(isPersonalColumn('h_andy')).toBe(true);
    expect(isPersonalColumn('Mail')).toBe(true);
    expect(isPersonalColumn('Mobile')).toBe(true);
    expect(isPersonalColumn('Strasse')).toBe(true);
    expect(isPersonalColumn('Address')).toBe(true);
    expect(isPersonalColumn('Customer Name')).toBe(true);

    const setup = await setupOrganization(ctx.app);
    const api = client(ctx.app, { cookie: setup.cookie });
    const text = [
      'Name,Email,Billing Name,Phone,Street,e_mail,Handy,em_ail,h_andy,Lineitem sku,Lineitem quantity,Created at,Shipping Country,Financial Status,Fulfillment Status',
      `1001,${SECRET.plainMail},${SECRET.plainName},555-0100,${SECRET.street},${SECRET.mail},${SECRET.phone},${SECRET.splitMail},${SECRET.splitPhone},GLAS-250,1,2027-03-02,DE,paid,fulfilled`,
    ].join('\n');
    const preview = await api.post('/imports', {
      fileName: 'liste.csv',
      text,
      mapping: {
        e_mail: 'sku',
        Handy: 'fulfillment_status',
        em_ail: 'financial_status',
        h_andy: 'destination_country',
      },
    });
    expect(preview.status, JSON.stringify(preview.body)).toBe(201);
    expect(preview.body.dropped).toEqual(expect.arrayContaining(['e_mail', 'Handy', 'em_ail', 'h_andy', 'Email', 'Billing Name', 'Phone', 'Street']));
    expect(preview.body.mapping).not.toHaveProperty('e_mail');
    expect(preview.body.mapping).not.toHaveProperty('Handy');
    expect(preview.body.mapping.Name).toBe('external_number');
    expect(preview.body.orders[0].lines[0].sku).toBe('GLAS-250');
    expect(preview.body.orders[0].fulfillmentStatus).toBe('fulfilled');
    for (const value of Object.values(SECRET)) expect(JSON.stringify(preview.body)).not.toContain(value);
    expect(await textHits(ctx.db, Object.values(SECRET))).toEqual([]);

    const committed = await api.post(`/imports/${preview.body.id}/commit`);
    expect(committed.status, JSON.stringify(committed.body)).toBe(200);
    expect(await textHits(ctx.db, Object.values(SECRET))).toEqual([]);
    expect(await textHits(ctx.db, ['1001'])).not.toEqual([]);
  }, 60_000);

  it('rejects organisation, packaging and duties writes in demo mode and stores nothing', async () => {
    const cookie = (await setupOrganization(ctx.app)).cookie;
    const admin = client(ctx.app, { cookie });
    const beforeOrg = await ctx.db.selectFrom('organization').select(['name', 'mail_from_address']).executeTakeFirstOrThrow();
    const saved = await admin.put('/packaging/profile', {
      producerStatus: 'unknown',
      manufacturerStatus: 'unknown',
      lucidRegistrationNumber: 'BEISPIEL-NICHT-ECHT',
      servicePackOnly: false,
      defaultShippingPackId: null,
    });
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    const beforeProfile = await ctx.db.selectFrom('packaging_profile').select(['lucid_registration_number', 'service_pack_only', 'previous_year_mass_mg']).executeTakeFirstOrThrow();

    config.demoMode = true;
    try {
      expect((await admin.patch('/organization', { name: 'Demo geaendert', mailFromAddress: 'spoof@example.org' })).status).toBe(403);
      expect((await admin.put('/packaging/profile', {
        producerStatus: 'recorded_yes',
        manufacturerStatus: 'recorded_yes',
        lucidRegistrationNumber: 'DE-DEMO',
        servicePackOnly: true,
        defaultShippingPackId: null,
      })).status).toBe(403);
      expect((await admin.put('/duties/previous-year', { massMg: 1000 })).status).toBe(403);
      expect((await admin.post('/packs', { name: 'Demo-Karton', kind: 'shipping', validFrom: '2027-01-01' })).status).toBe(403);
      expect((await admin.post('/orders', { externalNumber: 'DEMO-1', orderedOn: '2027-03-02', destinationCountry: 'DE', lines: [{ sku: 'X', quantity: 1 }] })).status).toBe(403);
      expect((await admin.post('/reports', { typeCode: 'HPM1', periodFrom: '2027-01-01', periodTo: '2027-12-31', systemId: '00000000-0000-7000-8000-000000000001' })).status).toBe(403);
      expect((await admin.get('/organization')).status).toBe(200);
      expect((await admin.get('/packaging/profile')).status).toBe(200);
      expect((await admin.get('/duties')).status).toBe(200);
      expect((await ctx.app.inject({ method: 'POST', url: '/api/v1/files', headers: { cookie, 'content-type': 'application/octet-stream', 'x-file-name': 'a.pdf' }, payload: 'x' })).statusCode).toBe(403);
    } finally {
      config.demoMode = false;
    }

    expect(await ctx.db.selectFrom('organization').select(['name', 'mail_from_address']).executeTakeFirstOrThrow()).toEqual(beforeOrg);
    expect(await ctx.db.selectFrom('packaging_profile').select(['lucid_registration_number', 'service_pack_only', 'previous_year_mass_mg']).executeTakeFirstOrThrow()).toEqual(beforeProfile);
    expect(await ctx.db.selectFrom('pack').select('id').execute()).toHaveLength(0);
    expect(await ctx.db.selectFrom('shop_order').select('id').execute()).toHaveLength(0);
    expect(await ctx.db.selectFrom('report').select('id').execute()).toHaveLength(0);
  });

  it('does not let the built-in reader create a task or a saved view', async () => {
    const cookie = (await setupOrganization(ctx.app)).cookie;
    const reader = client(ctx.app, { cookie: await userWithRole(ctx.app, cookie, 'Lesezugriff') });
    expect((await reader.post('/tasks', { title: 'Leser schreibt' })).status).toBe(403);
    expect((await reader.post('/person-views', { name: 'meine', params: '' })).status).toBe(403);
    expect(await ctx.db.selectFrom('task').select('id').where('title', '=', 'Leser schreibt').execute()).toHaveLength(0);
    expect(await ctx.db.selectFrom('saved_view').select('id').where('name', '=', 'meine').execute()).toHaveLength(0);

    const staff = client(ctx.app, { cookie: await userWithRole(ctx.app, cookie, 'Mitarbeit', 'mitarbeit@example.org') });
    expect((await staff.post('/tasks', { title: 'Mitarbeit schreibt' })).status).toBe(201);
    expect((await staff.post('/person-views', { name: 'eigene', params: 'q=a' })).status).toBe(201);
  });
});
