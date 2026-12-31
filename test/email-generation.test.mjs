import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { completeCreation,parseCreation } from '../dist/create-options.js';
import { renderProject,generationReport } from '../dist/generation.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const options=modules=>completeCreation(parseCreation(['sample-app','--no-install',...(modules?['--modules',modules]:[])]));
const render=modules=>renderProject(root,options(modules));
test('email is opt-in and adds an explicit local operator, not automatic external sends',()=>{
  const core=render(),selected=render('email');
  assert.ok(!core.has('apps/api/migrations/0017_email_delivery.sql'));
  assert.deepEqual(core.get('package-lock.json'),selected.get('package-lock.json'));
  assert.deepEqual(core.get('apps/api/src/features/auth/provider.ts'),selected.get('apps/api/src/features/auth/provider.ts'));
  assert.equal(JSON.parse(selected.get('package.json')).scripts['auth:deliver-mail'],'node scripts/local-email-deliver.mjs');
  assert.match(selected.get('scripts/email-provider.mjs').toString(),/https:\/\/api\.resend\.com\/emails/);
});
test('email composes after every prior opt-in and preserves deterministic plans',()=>{
  const order='storybook,pwa,feature-flags,notifications,storage,api-keys,analytics,webhooks,google,multi-tenant,teams,approval,2fa,email';
  const all='email,2fa,approval,teams,google,webhooks,analytics,api-keys,storage,notifications,feature-flags,pwa,storybook';
  const combo=render(all);
  assert.deepEqual(generationReport(options(all),combo),generationReport(options(order),render(order)));
  assert.match(combo.get('tests/auth-local.test.ts').toString(),/await migrate\(db,\['0016_two_factor.sql'\]\);\n  await migrate\(db,\['0017_email_delivery.sql'\]\);/);
});
