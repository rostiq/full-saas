import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { completeCreation,parseCreation } from '../dist/create-options.js';
import { renderProject,generationReport } from '../dist/generation.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const options=modules=>completeCreation(parseCreation(['sample-app','--no-install',...(modules?['--modules',modules]:[])]));
const render=modules=>renderProject(root,options(modules));
test('local AI is independently selectable without dependencies, cloud endpoints or default provider config',()=>{
  const core=render(),selected=render('ai');
  assert.ok(!core.has('apps/api/migrations/0019_local_ai.sql'));
  assert.deepEqual(core.get('package-lock.json'),selected.get('package-lock.json'));
  assert.match(selected.get('apps/api/src/features/ai/config.ts').toString(),/http:\/\/127\.0\.0\.1:11434/);
  assert.match(selected.get('apps/api/src/features/ai/provider.ts').toString(),/num_predict:aiLimits.outputTokens/);
  assert.match(selected.get('apps/api/migrations/0019_local_ai.sql').toString(),/inference receipt immutable/);
});
test('AI composes after all previous modules with deterministic plan and shared provider transport',()=>{
  const order='storybook,pwa,feature-flags,notifications,storage,api-keys,analytics,webhooks,google,multi-tenant,teams,approval,2fa,email,billing,ai';
  const all='ai,billing,email,2fa,approval,teams,google,webhooks,analytics,api-keys,storage,notifications,feature-flags,pwa,storybook';
  const combo=render(all);
  assert.deepEqual(generationReport(options(all),combo),generationReport(options(order),render(order)));
  assert.match(combo.get('tests/auth-local.test.ts').toString(),/await migrate\(db,\['0018_test_billing.sql'\]\);\n  await migrate\(db,\['0019_local_ai.sql'\]\);/);
  assert.match(combo.get('apps/api/src/app.ts').toString(),/integrationTransport:typeof fetch=fetch/);
});
