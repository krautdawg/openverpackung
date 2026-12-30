import { expect, test } from '@playwright/test';
import { signIn } from './helpers.ts';

test('the year page shows one sum heading and an empty year', async ({ page }) => {
  await signIn(page);
  await page.goto('/app/mengen');
  await expect(page.getByRole('heading', { level: 1, name: /eine Summe je Material/ })).toBeVisible();
  await expect(page.getByText('Dieses Jahr hat noch keine Buchung.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Packung wiegen' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('Lizenz');
  await expect(page.locator('body')).not.toContainText('gemeldet');
});

test('open points are decided on their own page', async ({ page }) => {
  await signIn(page);
  await page.goto('/app/offen');
  await expect(page.getByRole('heading', { level: 1, name: 'Offene Punkte' })).toBeVisible();
  await expect(page.getByText('Keine offenen Punkte.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Zu den Mengen' })).toBeVisible();
});
