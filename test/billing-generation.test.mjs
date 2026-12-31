import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { completeCreation,parseCreation } from '../dist/create-options.js';
import { renderProject,generationReport } from '../dist/generation.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const options=modules=>completeCreation(parseCreation(['sample-app','--no-install',...(modules?['--modules',modules]:[])]));
const render=modules=>renderProject(root,options(modules));
test('billing is independently selectable test-only and has no new dependency or default provider secret',()=>{
  const core=render(),selected=render('billing');
  assert.ok(!core.has('apps/api/migrations/0018_test_billing.sql'));
  assert.deepEqual(core.get('package-lock.json'),selected.get('package-lock.json'));
  assert.match(selected.get('apps/api/src/features/billing/config.ts').toString(),/stripe-test-local/);
  assert.match(selected.get('apps/api/migrations/0018_test_billing.sql').toString(),/active entitlement requires verified event/);
  assert.match(selected.get('apps/api/src/features/billing/provider.ts').toString(),/livemode:z.literal\(false\)/);
});
test('billing composes after prior modules in deterministic order',()=>{
  const order='storybook,pwa,feature-flags,notifications,storage,api-keys,analytics,webhooks,google,multi-tenant,teams,approval,2fa,email,billing';
  const all='billing,email,2fa,approval,teams,google,webhooks,analytics,api-keys,storage,notifications,feature-flags,pwa,storybook';
  const combo=render(all);
  assert.deepEqual(generationReport(options(all),combo),generationReport(options(order),render(order)));
  assert.match(combo.get('tests/auth-local.test.ts').toString(),/await migrate\(db,\['0017_email_delivery.sql'\]\);\n  await migrate\(db,\['0018_test_billing.sql'\]\);/);
});
