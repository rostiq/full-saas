import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

// Reuse the generated starter's pinned browser and axe dependencies. Fulfill the
// reviewed static files at an isolated loopback origin; never request live URLs.
export async function verifyProjectLanding(root,app){
  const require=createRequire(join(app,'package.json'));
  const {chromium}=require('@playwright/test');
  const axe=require('@axe-core/playwright');
  const AxeBuilder=axe.default??axe.AxeBuilder;
  const origin='http://127.0.0.1:4179';
  const files=new Map([['/',['index.html','text/html']],['/landing.css',['landing.css','text/css']],['/landing.js',['landing.js','application/javascript']],['/favicon.png',['favicon.png','image/png']]]);
  const browser=await chromium.launch({headless:true});
  try{
    for(const [name,width,height] of [['desktop',1440,900],['tablet',768,1024],['mobile',320,720]]){
      const context=await browser.newContext({viewport:{width,height},permissions:['clipboard-read','clipboard-write']});
      try{
        const external=[];
        await context.route('**/*',async route=>{
          const url=new URL(route.request().url());
          if(url.origin!==origin){external.push(url.origin);await route.abort();return}
          const file=files.get(url.pathname);
          if(!file){await route.fulfill({status:404,body:''});return}
          await route.fulfill({status:200,contentType:file[1],body:readFileSync(join(root,'docs',file[0]))});
        });
        const page=await context.newPage();
        await page.goto(origin+'/');
        assert.equal(await page.getByRole('heading',{level:1}).count(),1);
        assert.equal(await page.getByText('Verified source · not yet on npm').isVisible(),true);
        assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://full-saas.js.org/');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,`${name} layout overflow`);
        const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
        assert.deepEqual(result.violations.map(v=>({id:v.id,targets:v.nodes.map(n=>n.target)})),[],`${name} accessibility`);
        const button=page.getByRole('button',{name:'Copy source quick start'});
        const expected=await button.getAttribute('data-copy');
        await button.click();
        await page.waitForFunction(()=>document.querySelector('#copy-status')?.textContent==='Command copied to clipboard.');
        assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),expected);
        assert.deepEqual(external,[]);
        console.log(`Project website ${name}: local layout, accessibility, metadata and clipboard passed.`);
      }finally{await context.close()}
    }
  }finally{await browser.close()}
}
