import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderProject,generationReport } from '../dist/generation.js';
import { completeCreation,parseCreation } from '../dist/create-options.js';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const options=(modules)=>completeCreation(parseCreation(['sample-app','--no-install',...(modules?['--modules',modules]:[])]));
const render=modules=>renderProject(root,options(modules));
test('PWA is opt-in, uses real icons and preserves the exact core dependency lock',()=>{
  const core=render(),pwa=render('pwa');
  assert.ok(!core.has('apps/web/public/pwa-sw.js'));
  assert.ok(!core.has('apps/web/public/pwa.webmanifest'));
  assert.doesNotMatch(core.get('apps/web/index.html').toString(),/pwa-/);
  assert.deepEqual(pwa.get('package-lock.json'),core.get('package-lock.json'));
  const manifest=JSON.parse(pwa.get('apps/web/public/pwa.webmanifest').toString());
  assert.deepEqual([manifest.name,manifest.display,manifest.scope,manifest.start_url],['sample-app','standalone','/','/']);
  for(const size of [192,512]){
    const bytes=pwa.get('apps/web/public/pwa-icon-'+size+'.png');
    assert.equal(bytes.toString('ascii',12,16),'IHDR');
    assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);
  }
  assert.equal([...pwa.keys()].some(file=>file.endsWith('.base64')),false);
  assert.match(pwa.get('apps/web/index.html').toString(),/pwa-register\.ts/);
  assert.match(pwa.get('.github/workflows/ci.yml').toString(),/npm run test:e2e\n      - run: npm run test:pwa/);
  assert.ok(pwa.has('tests/pwa.browser.ts'));
});
test('PWA and Storybook compose deterministically without a dependency overlay conflict',()=>{
  const catalog=render('storybook'),combined=render('pwa,storybook');
  assert.deepEqual(combined.get('package-lock.json'),catalog.get('package-lock.json'));
  const plan=generationReport(options('storybook,pwa'),combined);
  assert.deepEqual(plan.modules,['core','storybook','pwa']);
  const manifest=JSON.parse(combined.get('package.json').toString());
  assert.match(manifest.scripts.verify,/build:storybook$/);
  assert.match(manifest.scripts['test:pwa'],/playwright.pwa.config.ts/);
  assert.equal(combined.has('apps/web/.storybook/main.ts'),true);
  assert.equal(combined.has('apps/web/public/pwa-sw.js'),true);
  assert.deepEqual(generationReport(options('pwa,storybook'),render('storybook,pwa')),plan);
});
