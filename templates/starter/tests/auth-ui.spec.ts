import { test,expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { join,dirname,resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

function mailLink(email:string,purpose:'verify_email'|'reset_password'){
  const directory=process.env.FULL_SAAS_E2E_DIR;
  if(!directory)throw Error('Isolated test database unavailable');
  const require=createRequire(new URL('../apps/api/package.json',import.meta.url));
  const wrangler=resolve(dirname(require.resolve('wrangler/package.json')),'bin/wrangler.js');
  const address=Buffer.from(email,'utf8').toString('hex');
  const sql=`SELECT url FROM auth_local_mail WHERE recipient=CAST(X'${address}' AS TEXT) AND purpose='${purpose}' ORDER BY created_at DESC LIMIT 1`;
  const output=execFileSync(process.execPath,[wrangler,'d1','execute','DB','--config',join(directory,'wrangler.json'),
    '--persist-to',join(directory,'state'),'--local','--json','--command',sql],{encoding:'utf8',timeout:20_000});
  const data=JSON.parse(output);
  const url=data[0]?.results?.[0]?.url;
  if(typeof url!=='string')throw Error('Synthetic local mail was not delivered');
  return url;
}

test('real local signup, verification, login, logout, recovery and accessible EN/UA forms',async({page})=>{
  test.setTimeout(60000);
  const email='fixture-'+randomUUID()+'@example.invalid';
  const password='synthetic-browser-password-1',newPassword='synthetic-browser-password-2';
  await page.goto('/register');
  await expect(page.getByRole('heading',{name:'Create account'})).toBeVisible();
  await page.getByLabel('Name',{exact:true}).fill('Synthetic Browser');
  await page.getByLabel('Email address',{exact:true}).fill(email);
  await page.getByLabel('Password',{exact:true}).fill(password);
  await page.getByRole('combobox',{name:'Language'}).selectOption('uk');
  await expect(page.getByLabel('Електронна пошта',{exact:true})).toHaveValue(email);
  await page.getByRole('combobox',{name:'Тема'}).selectOption('dark');
  await expect(page.getByRole('heading',{name:'Створити акаунт'})).toBeVisible();
  const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(axe.violations).toEqual([]);
  await page.getByRole('combobox',{name:'Мова'}).selectOption('en');
  await page.getByRole('button',{name:'Create account'}).click();
  await expect(page.getByRole('status')).toContainText('Check your email');
  await page.goto(mailLink(email,'verify_email'));
  await expect(page.getByText('Email verified. You can now sign in.')).toBeVisible();
  await page.getByRole('link',{name:'Sign in'}).click();
  await page.getByLabel('Email address',{exact:true}).fill(email);
  await page.getByLabel('Password',{exact:true}).fill(password);
  await page.getByRole('button',{name:'Sign in'}).click();
  await expect(page.getByRole('button',{name:'Sign out'})).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button',{name:'Sign out'})).toBeVisible();
  await page.getByRole('button',{name:'Sign out'}).click();
  await expect(page.getByRole('link',{name:'Sign in'})).toBeVisible();
  await page.goto('/forgot-password');
  await page.getByLabel('Email address',{exact:true}).fill(email);
  await page.getByRole('button',{name:'Request reset link'}).click();
  await expect(page.getByRole('status')).toContainText('If the account can be recovered');
  await page.goto(mailLink(email,'reset_password'));
  await expect(page).toHaveURL(/\/reset-password$/);
  await expect(page.getByRole('heading',{name:'Set new password'})).toBeVisible();
  await page.getByLabel('New password',{exact:true}).fill(newPassword);
  await page.getByRole('button',{name:'Set new password'}).click();
  await expect(page.getByRole('status')).toContainText('Password updated');
  await page.goto('/login');
  await page.getByLabel('Email address',{exact:true}).fill(email);
  await page.getByLabel('Password',{exact:true}).fill(newPassword);
  await page.getByRole('button',{name:'Sign in'}).click();
  await expect(page.getByRole('button',{name:'Sign out'})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});
