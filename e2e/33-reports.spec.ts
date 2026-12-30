import { expect, test } from '@playwright/test';
import { signIn } from './helpers.ts';

test('report pages name the files and do not upload them', async ({ page }) => {
  await signIn(page);
  await page.goto('/app/meldungen');
  await expect(page.getByRole('heading', { level: 1, name: 'Meldungen' })).toBeVisible();
  await expect(page.getByText('Noch kein eingefrorener Bericht.')).toBeVisible();
  await expect(page.getByText('You upload the file in your own session. The app does not file.')).toBeVisible();
  await expect(page.getByText('Version 1 schreibt die unterjährige Meldung nicht.')).toBeVisible();
  const type = page.getByLabel('Art');
  await expect(type.locator('option')).toHaveText([/HPM1/, /HJM1/, /HNM1/, /HAM1/]);
  await expect(page.getByRole('button', { name: 'Hochladen' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Einreichen|Lizenzieren|Registrieren/ })).toHaveCount(0);

  await page.goto('/app/meldungen/00000000-0000-7000-8000-000000000001');
  await expect(page.getByRole('heading', { level: 1, name: 'Meldung' })).toBeVisible();
  await expect(page.getByText('Diese Meldung gibt es nicht.')).toBeVisible();
});
