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

test('native confirmation supports cancel, focus return and explicit confirmation',async({page})=>{
  await page.goto('/iframe.html?id=ui-dialog--confirmation&viewMode=story&globals=a11y.manual:!true');
  const trigger=page.getByRole('button',{name:'Open confirmation'});
  await trigger.click();
  const dialog=page.getByRole('dialog',{name:'Confirm example'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button',{name:'Cancel'})).toBeFocused();
  const result=await new AxeBuilder({page}).include('#storybook-root').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(result.violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);await expect(trigger).toBeFocused();
  await expect(page.getByRole('status')).toHaveCount(0);
  await trigger.click();
  await dialog.getByRole('button',{name:'Confirm',exact:true}).click();
  await expect(page.getByRole('status')).toHaveText('Example confirmed.');
  await expect(trigger).toBeFocused();
});

test('render failure exposes a safe recovery state without exception details',async({page})=>{
  await page.goto('/iframe.html?id=ui-errorboundary--fallback&viewMode=story&globals=a11y.manual:!true');
  await page.getByRole('button',{name:'Trigger example error'}).click();
  await expect(page.getByRole('heading',{name:'Something went wrong'})).toBeVisible();
  await expect(page.getByText('500',{exact:true})).toBeVisible();
  await expect(page.getByText('catalog synthetic fault',{exact:true})).toHaveCount(0);
  const result=await new AxeBuilder({page}).include('#storybook-root').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(result.violations).toEqual([]);
});

test('semantic shared table supports localized sort controls and keyboard scrolling',async({page})=>{
  await page.goto('/iframe.html?id=ui-datatable--directory&viewMode=story&globals=a11y.manual:!true');
  const table=page.getByRole('table',{name:'Приклад таблиці'});
  await expect(table.getByRole('row')).toHaveCount(3);
  const column=table.getByRole('columnheader',{name:'Назва запису'});
  await expect(column).toHaveAttribute('aria-sort','ascending');
  const region=page.getByRole('region',{name:'Приклад таблиці'});
  await region.focus();await expect(region).toBeFocused();
  const sort=column.getByRole('button');
  await sort.focus();await page.keyboard.press('Enter');
  await expect(column).toHaveAttribute('aria-sort','descending');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  const result=await new AxeBuilder({page}).include('#storybook-root').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(result.violations).toEqual([]);
});
