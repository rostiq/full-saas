import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const theme of ['light', 'dark'] as const) {
  test(`catalog Select supports ${theme}, keyboard, narrow screens and accessibility`, async ({ page }) => {
    const story = theme === 'dark' ? 'ui-select--dark' : 'ui-select--language';
    await page.goto(`/iframe.html?id=${story}&viewMode=story`);
    const select = page.getByRole('combobox', { name: 'Language' });
    await expect(select).toHaveValue('uk');
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await select.focus();
    await expect(select).toBeFocused();
    await select.press('Home');
    await expect(select).toHaveValue('en');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const result = await new AxeBuilder({ page }).include('#storybook-root').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(result.violations).toEqual([]);
    await page.screenshot({ path: test.info().outputPath(`catalog-${theme}.png`) });
  });
}
