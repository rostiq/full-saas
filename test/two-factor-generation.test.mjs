import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { completeCreation,parseCreation } from '../dist/create-options.js';
import { renderProject,generationReport } from '../dist/generation.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const options=modules=>completeCreation(parseCreation(['sample-app','--no-install',...(modules?['--modules',modules]:[])]));
const render=modules=>renderProject(root,options(modules));
test('2fa is independently selectable, uses the pinned provider and never exposes raw routes',()=>{
  const core=render(),selected=render('2fa');
  assert.ok(!core.has('apps/api/migrations/0016_two_factor.sql'));
  assert.deepEqual(core.get('package-lock.json'),selected.get('package-lock.json'));
  const migration=selected.get('apps/api/migrations/0016_two_factor.sql').toString();
  assert.match(migration,/two factor transition not authorized/);
  assert.match(migration,/credential_revision=credential_revision\+1/);
  assert.match(selected.get('apps/api/src/features/auth/provider.ts').toString(),/twoFactor\(\{issuer:'FullSaaS'/);
  assert.match(selected.get('apps/api/src/features/auth/factor.ts').toString(),/requiresTwoFactor:true/);
  assert.match(selected.get('apps/api/src/features/auth/factor.ts').toString(),/trustDevice:false/);
});
test('2fa composes after prior optional migrations with deterministic generation',()=>{
  const all='2fa,approval,teams,google,webhooks,analytics,api-keys,storage,notifications,feature-flags,pwa,storybook';
  const order='storybook,pwa,feature-flags,notifications,storage,api-keys,analytics,webhooks,google,multi-tenant,teams,approval,2fa';
  const combo=render(all);
  assert.deepEqual(generationReport(options(all),combo),generationReport(options(order),render(order)));
  assert.match(combo.get('tests/auth-local.test.ts').toString(),/await migrate\(db,\['0015_admin_approval.sql'\]\);\n  await migrate\(db,\['0016_two_factor.sql'\]\);/);
  assert.match(combo.get('apps/api/src/features/auth/provider.ts').toString(),/flow\?\[flow.plugin\]:\[\]/);
  assert.match(combo.get('scripts/local-restore-proof.mjs').toString(),/Synthetic factor restore verification failed/);
});
