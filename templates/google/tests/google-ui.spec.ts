import { test,expect } from '@playwright/test';

test('Google sign-in stays hidden without configuration and reports a rejected configured start',async({page})=>{
  await page.goto('/login');
  await expect(page.getByRole('heading',{name:'Sign in'})).toBeVisible();
  expect((await page.request.get('/api/auth/google/status')).status()).toBe(200);
  await expect(page.getByRole('button',{name:'Continue with Google'})).toHaveCount(0);
  await page.route('**/api/auth/google/status',route=>route.fulfill({status:200,json:{enabled:true}}));
  await page.route('**/api/auth/google/start',route=>route.fulfill({status:503,json:{error:{code:'AUTH_UNAVAILABLE'}}}));
  await page.reload();
  const button=page.getByRole('button',{name:'Continue with Google'});
  await expect(button).toBeVisible();
  await button.click();
  await expect(page.getByText('Google sign-in could not be completed. Try again.')).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});
