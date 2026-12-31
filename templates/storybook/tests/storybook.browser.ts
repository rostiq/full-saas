import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

for (const theme of ['light', 'dark'] as const) {
  test(`catalog Select supports ${theme}, keyboard, narrow screens and accessibility`, async ({ page }) => {
    const story = theme === 'dark' ? 'ui-select--dark' : 'ui-select--language';
    // Storybook's additive auto scan and Playwright's explicit axe scan
    // must not run on the same frame concurrently. Keep the full explicit
    // WCAG scan below; ordinary catalog visits still run the addon automatically.
    // https://github.com/chanzuckerberg/axe-storybook-testing/issues/103
    await page.goto(`/iframe.html?id=${story}&viewMode=story&globals=a11y.manual:!true`);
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

test('shared text field associates localized help and errors',async({page})=>{
  await page.goto('/iframe.html?id=ui-textfield--invalid&viewMode=story&globals=a11y.manual:!true');
  const field=page.getByRole('textbox',{name:'Назва облікового запису користувача'});
  await expect(field).toHaveAttribute('aria-invalid','true');
  await expect(field).toHaveAccessibleDescription('Введіть відображуване ім’я. Перевірте значення.');
  await field.focus();await expect(field).toBeFocused();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  const result=await new AxeBuilder({page}).include('#storybook-root').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(result.violations).toEqual([]);
});
