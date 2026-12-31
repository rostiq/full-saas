import { expect,test } from '@playwright/test';
test('built PWA serves only a generic offline document and recovers online',async({page,context,request})=>{
  await page.goto('/');
  const manifest=await request.get('/pwa.webmanifest');
  expect(manifest.ok()).toBe(true);
  expect(await manifest.json()).toMatchObject({id:'/',start_url:'/',scope:'/',display:'standalone'});
  for(const size of [192,512]){
    const icon=await request.get('/pwa-icon-'+size+'.png');
    expect(icon.ok()).toBe(true);
    const bytes=await icon.body();
    expect(bytes.readUInt32BE(16)).toBe(size);expect(bytes.readUInt32BE(20)).toBe(size);
  }
  await page.evaluate(async()=>{await navigator.serviceWorker.ready});
  await page.reload();
  await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  try{
    const response=await page.goto('/app/admin');
    expect(response?.status()).toBe(503);
    await expect(page.getByRole('heading',{name:'You are offline'})).toBeVisible();
    expect(await page.evaluate(async()=>{try{await fetch('/api/health');return true}catch{return false}})).toBe(false);
    expect(await page.evaluate(()=>caches.keys())).toEqual([]);
  }finally{await context.setOffline(false)}
  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);
  await expect(page.getByRole('heading',{name:'You are offline'})).toHaveCount(0);
});
