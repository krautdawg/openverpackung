import { expect, test } from '@playwright/test';
import { signIn } from './helpers.ts';

test('deadlines and the folder show dates without a missing duty or a generated declaration', async ({ page }) => {
  await signIn(page);
  await page.goto('/app/termine');
  await expect(page.getByRole('heading', { level: 1, name: 'Termine' })).toBeVisible();
  await expect(page.getByText('Der Zeitpunkt bleibt unklar')).toBeVisible();
  await expect(page.getByText('keine Pflicht')).toHaveCount(0);
  await expect(page.getByText('no duty')).toHaveCount(0);
  await expect(page.getByText(/nennt den 15\.05\./)).toBeVisible();
  await expect(page.getByText(/nimmt das Portal bis zum 31\.12\./)).toBeVisible();
  await expect(page.getByText(/nur bis zum 31\.12\./)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Vorjahresmasse speichern' })).toBeVisible();
  await expect(page.getByText('12. September')).toHaveCount(0);
  await expect(page.getByText('12. November')).toHaveCount(0);

  await page.goto('/app/ordner');
  await expect(page.getByRole('heading', { level: 1, name: 'Ordner' })).toBeVisible();
  await expect(page.getByText('erzeugt keine Konformitätserklärung')).toBeVisible();
  await expect(page.getByText('sagt nicht, dass eine Packung konform ist')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Erklärung erzeugen' })).toHaveCount(0);
});
