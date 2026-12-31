import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('public home is minimal, protected shell is absent before sign-in, and both remain accessible', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: await page.title() })).toBeVisible();
  await expect(page.getByRole('banner')).toContainText(await page.title());
  await expect(page.getByRole('link', { name: 'FullSaaS' })).toBeVisible();
  await expect(page.getByText('Your workspace starts here.')).toBeVisible();
  await expect(page.getByRole('link',{name:'Sign in'})).toHaveAttribute('href','/login');
  await expect(page.getByRole('link',{name:'Create account'})).toHaveAttribute('href','/register');
  await expect(page.getByRole('link',{name:'API contract'})).toHaveCount(0);
  await page.getByRole('combobox',{name:'Theme'}).selectOption('light');
  expect(await page.getByRole('main').evaluate(element=>getComputedStyle(element.parentElement!).backgroundColor)).toBe('rgb(255, 255, 255)');
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content','Your workspace starts here.');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze()).violations).toEqual([]);
  await expect(page.getByText('Operational', { exact: true })).toHaveCount(0);
  await page.goto('/app');
  await expect(page.getByRole('heading',{name:'Sign in to your workspace'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'System status'})).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(results.violations).toEqual([]);
});
test('API reports healthy using the migrated local D1 database', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.ok()).toBe(true);
  expect(await response.json()).toEqual({ status: 'ready', api: 'up', database: 'up' });
  expect((await request.get('/api/app/summary')).status()).toBe(401);
  expect((await request.get('/api/does-not-exist')).status()).toBe(404);
});

test('preferences persist and remain accessible with long Ukrainian labels', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Language' }).selectOption('uk');
  await expect(page.getByText('Ваш робочий простір починається тут.')).toBeVisible();
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content','Ваш робочий простір починається тут.');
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
  await expect(page.getByText('Ваш робочий простір починається тут.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(results.violations).toEqual([]);
  await page.getByRole('combobox', { name: 'Тема' }).selectOption('system');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('public policy routes remain unpublished until explicitly configured',async({page})=>{
  await page.goto('/');
  await expect(page.getByRole('link',{name:'Privacy policy'})).toHaveCount(0);
  await expect(page.getByRole('link',{name:'Terms of use'})).toHaveCount(0);
  for(const path of ['/privacy','/terms','/unknown-public']){
    await page.goto(path);
    await expect(page.getByRole('heading',{name:'Page not found.'})).toBeVisible();
    await expect(page.getByText('Your workspace starts here.')).toHaveCount(0);
  }
});
