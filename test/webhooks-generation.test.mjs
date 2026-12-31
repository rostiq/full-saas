import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { completeCreation,parseCreation } from '../dist/create-options.js';
import { renderProject,generationReport } from '../dist/generation.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const options=modules=>completeCreation(parseCreation(['sample-app','--no-install',...(modules?['--modules',modules]:[])]));
const render=modules=>renderProject(root,options(modules));
test('signed inbound webhook integration is opt-in, no added dependencies or raw secrets',()=>{
  const core=render(),selected=render('webhooks');
  assert.ok(!core.has('apps/api/migrations/0011_webhook_receipts.sql'));
  assert.doesNotMatch(core.get('apps/api/src/app.ts').toString(),/receiveWebhook/);
  assert.deepEqual(core.get('package-lock.json'),selected.get('package-lock.json'));
  assert.match(selected.get('apps/api/src/app.ts').toString(),/api\/webhooks\/receive/);
  assert.match(selected.get('apps/api/src/features/webhooks/signature.ts').toString(),/crypto.subtle.verify/);
  assert.match(selected.get('apps/web/src/features/workspace/WorkspaceShell.tsx').toString(),/item.route!=='webhooks'/);
});
test('webhooks composes after other optional migrations and retains administrator-only navigation',()=>{
  const all='webhooks,analytics,api-keys,storage,notifications,feature-flags,pwa,storybook';
  const order='storybook,pwa,feature-flags,notifications,storage,api-keys,analytics,webhooks';
  const combo=render(all);
  assert.deepEqual(generationReport(options(all),combo),generationReport(options(order),render(order)));
  const native=combo.get('tests/auth-local.test.ts').toString();
  assert.match(native,/await migrate\(db,\['0009_api_keys.sql'\]\);\n  await migrate\(db,\['0010_usage_analytics.sql'\]\);\n  await migrate\(db,\['0011_webhook_receipts.sql'\]\);/);
  assert.match(combo.get('apps/web/src/features/workspace/WorkspaceShell.tsx').toString(),/item.route!=='analytics'&&item.route!=='webhooks'/);
});
