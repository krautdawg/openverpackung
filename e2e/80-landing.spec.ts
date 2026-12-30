import { expect, test } from '@playwright/test';
import { signIn } from './helpers.ts';

// The landing page at /, phone first, without JavaScript (decision D14).

test.use({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });

test('landing: the first screen says what, for whom and what next, and leads into the demo', async ({ page, browser }) => {
  await signIn(page); // an install with an organisation; a fresh one sends / to the setup
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
  const visitor = await ctx.newPage();
  const foreign: string[] = [];
  visitor.on('request', (r) => {
    if (new URL(r.url()).hostname !== 'localhost') foreign.push(r.url());
  });
  await visitor.goto('/');
  await expect(visitor.locator('html')).toHaveAttribute('lang', 'de');
  const h1 = visitor.getByRole('heading', { level: 1, name: 'Jedes Kilogramm nennt seine Quelle.' });
  await expect(h1).toBeInViewport();
  const cta = visitor.getByRole('link', { name: 'Demo öffnen' }).first();
  await expect(cta).toBeInViewport();
  expect((await cta.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  expect(await visitor.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect(visitor.getByRole('heading', { level: 2, name: 'Zwei Dateien, eine Summe.' })).toBeVisible();
  expect(foreign).toEqual([]);

  // Without JavaScript the app cannot route on to its sign-in; the link itself must reach the app.
  await cta.click();
  await expect(visitor).toHaveURL(/\/app\/$/);
  await ctx.close();
});

test('landing: the English page is its own copy and switches back', async ({ page }) => {
  await signIn(page);
  await page.context().clearCookies();
  await page.goto('/?lang=en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Every kilogram names its source.');
  await expect(page.getByRole('link', { name: 'Open the demo' })).toHaveAttribute('href', '/app/');
  await page.getByRole('link', { name: 'Deutsch' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Jedes Kilogramm nennt seine Quelle.');
});
