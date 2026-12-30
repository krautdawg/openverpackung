import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { codeAt, currentStep } from '../src/server/auth/totp.ts';
import { signIn } from './helpers.ts';

test('whole job: the four figures appear in the year book, the report and the sheet, and the sheet does not say the file was filed', async ({ page }) => {
  test.setTimeout(120_000);
  await signIn(page);
  const post = (url: string, data: unknown) => page.request.post(url, { headers: { 'idempotency-key': randomUUID() }, data });
  const carton = await (await post('/api/v1/packs', { name: 'KARTON-S', kind: 'shipping', sku: 'KARTON-S', validFrom: '2027-01-01' })).json();
  expect((await post(`/api/v1/packs/${carton.id}/components`, { name: 'Karton', materialCode: '20000', milligrams: 180000, source: 'weighed', validFrom: '2027-01-01' })).ok()).toBeTruthy();
  expect((await post(`/api/v1/packs/${carton.id}/components`, { name: 'Klebeband', materialCode: '50000', milligrams: 3000, source: 'weighed', validFrom: '2027-01-01' })).ok()).toBeTruthy();
  const glass = await (await post('/api/v1/packs', { name: 'GLAS-250', kind: 'product', sku: 'GLAS-250', validFrom: '2027-01-01' })).json();
  expect((await post(`/api/v1/packs/${glass.id}/components`, { name: 'Glas', materialCode: '10000', milligrams: 210000, source: 'supplier_sheet', validFrom: '2027-01-01' })).ok()).toBeTruthy();
  expect((await post(`/api/v1/packs/${glass.id}/components`, { name: 'Deckel', materialCode: '50000', milligrams: 4000, source: 'supplier_sheet', validFrom: '2027-01-01' })).ok()).toBeTruthy();
  const cup = await (await post('/api/v1/packs', { name: 'Becher', kind: 'product', sku: 'BECHER', validFrom: '2027-01-01' })).json();
  expect((await post(`/api/v1/packs/${cup.id}/components`, { name: 'Becher', materialCode: '68000', milligrams: 12500, source: 'weighed', validFrom: '2027-01-01' })).ok()).toBeTruthy();
  expect((await page.request.put('/api/v1/packaging/profile', { data: { producerStatus: 'unknown', manufacturerStatus: 'unknown', lucidRegistrationNumber: 'BEISPIEL-NICHT-ECHT', servicePackOnly: false, defaultShippingPackId: carton.id, previousYearMassMg: 1_000_000_000 } })).ok()).toBeTruthy();
  expect((await post('/api/v1/packaging/systems', { operatorId: 'DE0000000000001', registrationNumber: 'BEISPIEL-NICHT-ECHT', validFrom: '2027-01-01' })).ok()).toBeTruthy();
  for (const order of [
    { externalNumber: '#1001', orderedOn: '2027-03-02', destinationCountry: 'DE', financialStatus: 'paid', lines: [{ sku: 'GLAS-250', quantity: 2 }, { sku: 'BECHER', quantity: 1 }] },
    { externalNumber: '#1002', orderedOn: '2027-03-04', destinationCountry: 'FR', financialStatus: 'paid', lines: [{ sku: 'GLAS-250', quantity: 1 }] },
    { externalNumber: '#1003', orderedOn: '2027-03-05', destinationCountry: 'DE', financialStatus: 'paid', lines: [{ sku: 'GLAS-250', quantity: 1 }] },
    { externalNumber: '#1004', orderedOn: '2027-03-06', destinationCountry: 'DE', financialStatus: 'refunded', lines: [{ sku: 'GLAS-250', quantity: 1 }] },
  ]) expect((await post('/api/v1/orders', order)).ok()).toBeTruthy();

  await page.goto('/app/auftraege');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('#1002')).toBeVisible();
  await page.goto('/app/mengen');
  await page.getByRole('spinbutton', { name: 'Jahr' }).fill('2027');
  for (const figure of ['0,630', '0,360', '0,018', '0,013']) await expect(page.getByText(figure).first()).toBeVisible();

  await page.goto('/app/meldungen');
  await page.locator('#report-from').fill('2027-01-01');
  await page.locator('#report-to').fill('2027-12-31');
  await page.getByRole('button', { name: 'Entwurf anlegen' }).click();
  await expect(page).toHaveURL(/\/app\/meldungen\//);
  for (const figure of ['0,630', '0,360', '0,018', '0,013']) await expect(page.getByText(figure).first()).toBeVisible();
  const saved = JSON.parse(readFileSync('test-results/.e2e-admin.json', 'utf8')) as { secret: string };
  const stepped = await page.request.post('/api/v1/auth/step-up', { data: { code: codeAt(saved.secret, currentStep()) } });
  expect(stepped.ok()).toBeTruthy();
  await page.getByRole('checkbox', { name: 'Ich wähle diese Art ausdrücklich.' }).check();
  await page.getByRole('button', { name: 'Ausgabe bestätigen' }).click();
  await expect(page.getByText('Die App lädt die Datei nicht zu LUCID oder zu einem System hoch.')).toBeVisible();
  const sheet = await page.request.get(await page.getByRole('link', { name: 'Systembogen ansehen' }).getAttribute('href') ?? '');
  expect(sheet.ok()).toBeTruthy();
  const raw = (await sheet.body()).toString('latin1');
  const pdf = raw + [...raw.matchAll(/<([0-9A-Fa-f]+)>/g)].map((m) => Buffer.from(m[1]!, 'hex').toString('latin1')).join('');
  for (const figure of ['0,630', '0,360', '0,018', '0,013']) expect(pdf).toContain(figure);
  expect(pdf).not.toMatch(/wurde eingereicht|filed/);
});
