import { expect,type Page } from '@playwright/test';
import { base32 } from '@better-auth/utils/base32';
import { createOTP } from '@better-auth/utils/otp';

async function primary(page:Page,email:string,password:string){
  await page.goto('/login');
  await page.getByLabel('Email address',{exact:true}).fill(email);
  await page.getByLabel('Password',{exact:true}).fill(password);
  const attempt=()=>Promise.all([
    page.waitForResponse(response=>new URL(response.url()).pathname==='/api/auth/sign-in/email'&&response.request().method()==='POST'),
    page.getByRole('button',{name:'Sign in',exact:true}).click(),
  ]).then(([response])=>response);
  let response=await attempt();
  if(response.status()===429){
    const retry=response.headers()['retry-after'];expect(retry).toMatch(/^\d+$/);
    const wait=Number(retry);expect(wait).toBeGreaterThanOrEqual(0);expect(wait).toBeLessThanOrEqual(10);
    await new Promise(resolve=>setTimeout(resolve,(wait+1)*1000));
    response=await attempt();
  }
  expect(response.status()).toBe(200);
  await expect(page.getByRole('heading',{name:'Two-factor authentication'})).toBeVisible();
  expect((await page.request.get('/api/app/summary')).status()).toBe(401);
}
async function signOut(page:Page){
  // The account menu is the same for desktop and mobile.
  await page.locator('summary').click();
  await page.getByRole('button',{name:'Sign out'}).click();
  await expect(page.getByRole('link',{name:'Sign in'})).toBeVisible();
}
export async function proveFactorBrowser(page:Page,email:string,password:string){
  await page.goto('/app/settings/security');
  const factor=page.getByRole('region',{name:'Two-factor authentication'});
  await expect(factor.getByText('Two-factor authentication is not enabled.')).toBeVisible();
  await factor.getByLabel('Password',{exact:true}).fill(password);
  await factor.getByRole('button',{name:'Set up two-factor authentication'}).click();
  await expect(factor.getByText('Backup codes',{exact:true})).toBeVisible();
  const seed=await factor.locator('code').innerText();
  const backup=await factor.getByRole('listitem').first().innerText();
  const otp=createOTP(base32.decode(seed)),step=Math.floor(Date.now()/30000),setupCode=await otp.hotp(step);
  await factor.getByLabel('Authenticator code',{exact:true}).fill(setupCode);
  await factor.getByRole('button',{name:'Verify code'}).click();
  await expect(factor.getByText('Two-factor authentication is enabled.')).toBeVisible();
  await expect(factor.getByText('Backup codes',{exact:true})).toHaveCount(0);
  await page.reload();await expect(factor.getByText('Two-factor authentication is enabled.')).toBeVisible();
  await signOut(page);
  await primary(page,email,password);
  await page.getByRole('button',{name:'Use backup code'}).click();
  await page.getByLabel('Backup code',{exact:true}).fill(backup);
  await page.getByRole('button',{name:'Verify code'}).click();
  await expect(page).toHaveURL(/\/app$/);
  await signOut(page);
  await primary(page,email,password);
  const code=await otp.hotp(Math.floor(Date.now()/30000)+1);
  expect(code).not.toBe(setupCode);
  await page.getByLabel('Authenticator code',{exact:true}).fill(code);
  await page.getByRole('button',{name:'Verify code'}).click();
  await expect(page).toHaveURL(/\/app$/);
}
