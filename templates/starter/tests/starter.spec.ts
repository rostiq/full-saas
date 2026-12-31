import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('dashboard displays real service readiness and remains accessible', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your workspace' })).toBeVisible();
  await expect(page.getByRole('banner')).toContainText(await page.title());
  await expect(page.getByRole('link', { name: 'FullSaaS' })).toBeVisible();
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

test('preferences persist and remain accessible with long Ukrainian labels', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Language' }).selectOption('uk');
  await expect(page.getByRole('heading', { name: 'Ваш робочий простір' })).toBeVisible();
  const language = page.getByRole('combobox', { name: 'Мова' });
  await expect(language).toHaveValue('uk');
  expect(await language.evaluate(element => parseFloat(getComputedStyle(element).paddingInlineEnd))).toBeGreaterThanOrEqual(32);
  await page.getByRole('combobox', { name: 'Тема' }).selectOption('dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const darkColor = await page.getByRole('banner').getByText(await page.title(), { exact: true }).evaluate(element => getComputedStyle(element).color);
  expect(darkColor).toBe('rgb(154, 184, 255)');
  await expect(page.getByRole('contentinfo')).toContainText('Створено за допомогою');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  await expect(page.getByRole('combobox', { name: 'Тема' })).toHaveValue('dark');
  await expect(page.getByText('Працює', { exact: true })).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(results.violations).toEqual([]);
  await page.getByRole('combobox', { name: 'Тема' }).selectOption('system');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
