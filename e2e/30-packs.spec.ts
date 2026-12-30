import { expect, test } from '@playwright/test';
import { signIn } from './helpers.ts';

test('packs keep a weighing, and the system field starts empty', async ({ page }) => {
  await signIn(page);
  await page.goto('/app/packungen');
  await expect(page.getByRole('heading', { level: 1, name: 'Packungen' })).toBeVisible();
  await page.getByLabel('Name').fill('KARTON-S');
  await page.getByLabel('Art', { exact: true }).selectOption('shipping');
  await page.getByLabel('Gültig ab').fill('2027-01-01');
  await page.getByRole('button', { name: 'Packung anlegen' }).click();
  await page.getByRole('link', { name: 'KARTON-S' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Packung' })).toBeVisible();
  await expect(page.getByText('Hinzufügen, nicht überschreiben.')).toBeVisible();
  await page.getByLabel('Teil').fill('Karton');
  await page.getByLabel('Gramm').fill('180,000');
  await page.getByLabel('Datum').fill('2027-01-01');
  await page.getByLabel('Quelle').selectOption('weighed');
  await page.getByLabel('Materialcode').selectOption('20000');
  await page.getByRole('button', { name: 'Wägung hinzufügen' }).click();
  await expect(page.getByRole('cell', { name: '180,000' })).toBeVisible();
  await expect(page.getByText('Eine leere Quelle kann nicht zählen.')).toBeVisible();

  await page.goto('/app/packungen/00000000-0000-7000-8000-000000000001');
  await expect(page.getByRole('heading', { level: 1, name: 'Packung' })).toBeVisible();

  await page.goto('/app/einstellungen/verpackung');
  await expect(page.getByRole('heading', { name: 'Verpackung' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Hersteller, erweiterte Herstellerverantwortung' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Erzeuger, PPWR' })).toBeVisible();
  await expect(page.getByLabel('Systembetreiber-ID')).toHaveValue('');
  await expect(page.locator('body')).not.toContainText('DE0000000000001');
  await expect(page.getByText('Keine geschlossene gesetzliche Liste.')).toBeVisible();
  await expect(page.getByText('Er ist keine Freistellung und keine Freigabe.')).toBeVisible();
  await page.getByLabel('Registrierungsnummer', { exact: true }).fill('BEISPIEL-NICHT-ECHT');
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Die Nummer belegt die Registrierung nicht als Systembeteiligung.')).toBeVisible();
});
