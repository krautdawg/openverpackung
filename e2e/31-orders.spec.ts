import { expect, test } from '@playwright/test';
import { createDb } from '../src/server/db.ts';
import { signIn } from './helpers.ts';

const SAMPLE = [
  'Name,Created at,Financial Status,Fulfillment Status,Shipping Country,Lineitem sku,Lineitem quantity,Lineitem requires shipping,E-Mail,Street',
  '#I1001,2027-03-02 10:15:00 +0100,paid,fulfilled,DE,IMPORT-GLAS,2,true,ada@example.com,Lindenweg 1',
  '#I1001,,,,,IMPORT-BECHER,1,true,,',
  '#I1002,2027-03-04 11:00:00 +0100,paid,fulfilled,FR,IMPORT-GLAS,1,true,ada@example.com,Lindenweg 1',
  '#I1003,2027-03-05 09:40:00 +0100,paid,fulfilled,DE,IMPORT-GLAS,1,true,ada@example.com,Lindenweg 1',
  '#I1004,2027-03-06 16:05:00 +0100,refunded,fulfilled,DE,IMPORT-GLAS,1,true,ada@example.com,Lindenweg 1',
].join('\n');

test('import drops personal columns and books a German shipment once', async ({ page }) => {
  await signIn(page);
  const me = await (await page.request.get('/api/v1/auth/me')).json();
  const seeded = await seed(me.organization.id as string);
  try {
  await page.goto('/app/einlesen');
  await expect(page.getByRole('heading', { level: 1, name: 'Einlesen' })).toBeVisible();
  await page.locator('#order-file').setInputFiles({ name: 'liste.csv', mimeType: 'text/csv', buffer: Buffer.from(SAMPLE) });
  await expect(page.getByRole('cell', { name: '#I1001' })).toBeVisible();
  await expect(page.getByText('ada@example.com')).toHaveCount(0);
  await expect(page.getByText('Lindenweg')).toHaveCount(0);
  await expect(page.getByText('Verworfen: E-Mail, Street.')).toBeVisible();
  await page.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(page.getByText('4 Aufträge übernommen.')).toBeVisible();

  const list = await (await page.request.get('/api/v1/orders')).json();
  expect(JSON.stringify(list)).not.toContain('ada@example.com');
  const sums: Record<string, number> = {};
  for (const item of list.items as { bookedMilligrams: { materialCode: string; milligrams: number }[]; externalNumber: string; counted: boolean }[]) {
    for (const row of item.bookedMilligrams) sums[row.materialCode] = (sums[row.materialCode] ?? 0) + row.milligrams;
  }
  expect(sums['10000']).toBe(630000);
  expect(sums['20000']).toBe(360000);
  expect(sums['50000']).toBe(18000);
  expect(sums['68000']).toBeUndefined();
  expect(list.items.find((o: { externalNumber: string }) => o.externalNumber === '#I1002').counted).toBe(false);
  expect(list.items.find((o: { externalNumber: string }) => o.externalNumber === '#I1004').counted).toBe(false);

  await page.goto('/app/auftraege');
  await expect(page.getByRole('heading', { level: 1, name: 'Aufträge' })).toBeVisible();
  await expect(page.getByRole('cell', { name: '#I1001' })).toBeVisible();
  await expect(page.getByText('Erstattung offen').first()).toBeVisible();
  await expect(page.getByText('ada@example.com')).toHaveCount(0);
  } finally {
    await unseed(me.organization.id as string, seeded);
  }
});

async function seed(organizationId: string) {
  const db = createDb(process.env.E2E_DATABASE_URL ?? 'postgres://openapps:openapps@127.0.0.1:55440/openverpackung_e2e');
  try {
    const system = await db.insertInto('packaging_system').values({
      organization_id: organizationId,
      operator_id: 'DE0000000000099',
      valid_from: '2027-01-01',
    }).returning('id').executeTakeFirstOrThrow();
    const shipping = await db.insertInto('pack').values({
      organization_id: organizationId, name: 'IMPORT-KARTON', kind: 'shipping', sku: 'IMPORT-KARTON', valid_from: '2027-01-01',
    }).returning('id').executeTakeFirstOrThrow();
    await db.insertInto('pack_component').values([
      { organization_id: organizationId, pack_id: shipping.id, name: 'Karton', material_code: '20000', milligrams: 180000, source: 'weighed', valid_from: '2027-01-01' },
      { organization_id: organizationId, pack_id: shipping.id, name: 'Klebeband', material_code: '50000', milligrams: 3000, source: 'weighed', valid_from: '2027-01-01' },
    ]).execute();
    const glass = await db.insertInto('pack').values({
      organization_id: organizationId, name: 'IMPORT-GLAS', kind: 'product', sku: 'IMPORT-GLAS', valid_from: '2027-01-01',
    }).returning('id').executeTakeFirstOrThrow();
    await db.insertInto('pack_component').values([
      { organization_id: organizationId, pack_id: glass.id, name: 'Glas', material_code: '10000', milligrams: 210000, source: 'supplier_sheet', valid_from: '2027-01-01' },
      { organization_id: organizationId, pack_id: glass.id, name: 'Deckel', material_code: '50000', milligrams: 4000, source: 'supplier_sheet', valid_from: '2027-01-01' },
    ]).execute();
    const cup = await db.insertInto('pack').values({
      organization_id: organizationId, name: 'IMPORT-BECHER', kind: 'product', sku: 'IMPORT-BECHER', valid_from: '2027-01-01',
    }).returning('id').executeTakeFirstOrThrow();
    await db.insertInto('pack_component').values({
      organization_id: organizationId, pack_id: cup.id, name: 'Becher', material_code: '68000', milligrams: null, source: 'none', valid_from: '2027-01-01',
    }).execute();
    await db.insertInto('packaging_profile').values({ organization_id: organizationId, default_shipping_pack_id: shipping.id })
      .onConflict((oc) => oc.column('organization_id').doUpdateSet({ default_shipping_pack_id: shipping.id }))
      .execute();
    return { systemId: system.id, packIds: [shipping.id, glass.id, cup.id] };
  } finally {
    await db.destroy();
  }
}

async function unseed(organizationId: string, seeded: { systemId: string; packIds: string[] }) {
  const db = createDb(process.env.E2E_DATABASE_URL ?? 'postgres://openapps:openapps@127.0.0.1:55440/openverpackung_e2e');
  try {
    const orders = await db.selectFrom('shop_order').select('id').where('organization_id', '=', organizationId).where('external_number', 'in', ['#I1001', '#I1002', '#I1003', '#I1004']).execute();
    const orderIds = orders.map((o) => o.id);
    if (orderIds.length) {
      const lines = await db.selectFrom('order_line').select('id').where('order_id', 'in', orderIds).execute();
      const lineIds = lines.map((l) => l.id);
      const shipments = await db.selectFrom('shipment').select('id').where('order_id', 'in', orderIds).execute();
      const shipmentIds = shipments.map((s) => s.id);
      if (lineIds.length) await db.deleteFrom('booking').where('order_line_id', 'in', lineIds).execute();
      if (shipmentIds.length) await db.deleteFrom('booking').where('shipment_id', 'in', shipmentIds).execute();
      await db.deleteFrom('open_point').where('order_id', 'in', orderIds).execute();
      await db.deleteFrom('order_line').where('order_id', 'in', orderIds).execute();
      await db.deleteFrom('shipment').where('order_id', 'in', orderIds).execute();
      await db.deleteFrom('shop_order').where('id', 'in', orderIds).execute();
    }
    await db.updateTable('packaging_profile').set({ default_shipping_pack_id: null }).where('organization_id', '=', organizationId).where('default_shipping_pack_id', 'in', seeded.packIds).execute();
    await db.deleteFrom('pack_component').where('pack_id', 'in', seeded.packIds).execute();
    await db.deleteFrom('pack').where('id', 'in', seeded.packIds).execute();
    await db.deleteFrom('packaging_system').where('id', '=', seeded.systemId).execute();
  } finally {
    await db.destroy();
  }
}
