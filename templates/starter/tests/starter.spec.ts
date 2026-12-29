import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('dashboard displays real service readiness and remains accessible', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your workspace' })).toBeVisible();
  await expect(page.getByText('Operational', { exact: true })).toHaveCount(2);
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(page.getByText('Operational', { exact: true })).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(results.violations).toEqual([]);
});
test('API reports healthy using the migrated local D1 database', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ status: 'ready', api: 'up', database: 'up' });
  expect((await request.get('/api/does-not-exist')).status()).toBe(404);
});
