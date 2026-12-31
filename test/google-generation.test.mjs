import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { completeCreation,parseCreation } from '../dist/create-options.js';
import { renderProject,generationReport } from '../dist/generation.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const options=modules=>completeCreation(parseCreation(['sample-app','--no-install',...(modules?['--modules',modules]:[])]));
const render=modules=>renderProject(root,options(modules));
test('Google OIDC is opt-in, no new dependencies or preconfigured provider credentials',()=>{
  const core=render(),selected=render('google');
  assert.ok(!core.has('apps/api/migrations/0012_google_identity.sql'));
  assert.doesNotMatch(core.get('apps/api/src/app.ts').toString(),/googleStartRoute/);
  assert.deepEqual(core.get('package-lock.json'),selected.get('package-lock.json'));
  assert.match(selected.get('apps/api/src/app.ts').toString(),/api\/auth\/callback\/google/);
  assert.match(selected.get('apps/api/src/features/google/fence.ts').toString(),/requireIdTokenVerification:true/);
  assert.match(selected.get('apps/api/src/features/auth/provider.ts').toString(),/disableImplicitLinking:true/);
});
test('Google local OIDC composes after previous optional migrations',()=>{
  const all='google,webhooks,analytics,api-keys,storage,notifications,feature-flags,pwa,storybook';
  const order='storybook,pwa,feature-flags,notifications,storage,api-keys,analytics,webhooks,google';
  const combo=render(all);
  assert.deepEqual(generationReport(options(all),combo),generationReport(options(order),render(order)));
  assert.match(combo.get('tests/auth-local.test.ts').toString(),/await migrate\(db,\['0011_webhook_receipts.sql'\]\);\n  await migrate\(db,\['0012_google_identity.sql'\]\);/);
});
