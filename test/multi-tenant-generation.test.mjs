import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { completeCreation,parseCreation } from '../dist/create-options.js';
import { renderProject,generationReport } from '../dist/generation.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const options=modules=>completeCreation(parseCreation(['sample-app','--no-install',...(modules?['--modules',modules]:[])]));
const render=modules=>renderProject(root,options(modules));
test('tenant module is opt-in with explicit scoped notes and unchanged dependencies',()=>{
  const core=render(),selected=render('multi-tenant');
  assert.ok(!core.has('apps/api/migrations/0013_tenant_isolation.sql'));
  assert.doesNotMatch(core.get('apps/api/src/app.ts').toString(),/tenantsRoute/);
  assert.deepEqual(core.get('package-lock.json'),selected.get('package-lock.json'));
  assert.match(selected.get('apps/api/src/app.ts').toString(),/api\/app\/tenant\/records/);
  assert.match(selected.get('apps/api/src/features/tenants/scope.ts').toString(),/verifiedSessionPredicate/);
  assert.match(selected.get('apps/api/migrations/0013_tenant_isolation.sql').toString(),/FOREIGN KEY\(tenant_id,created_by\)/);
});
test('tenant isolation composes after other opt-in migrations without unrelated file sharing',()=>{
  const all='multi-tenant,google,webhooks,analytics,api-keys,storage,notifications,feature-flags,pwa,storybook';
  const order='storybook,pwa,feature-flags,notifications,storage,api-keys,analytics,webhooks,google,multi-tenant';
  const combo=render(all);
  assert.deepEqual(generationReport(options(all),combo),generationReport(options(order),render(order)));
  assert.match(combo.get('tests/auth-local.test.ts').toString(),/await migrate\(db,\['0012_google_identity.sql'\]\);\n  await migrate\(db,\['0013_tenant_isolation.sql'\]\);/);
});
