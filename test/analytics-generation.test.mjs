import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { completeCreation,parseCreation } from '../dist/create-options.js';
import { renderProject,generationReport } from '../dist/generation.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const options=modules=>completeCreation(parseCreation(['sample-app','--no-install',...(modules?['--modules',modules]:[])]));
const render=modules=>renderProject(root,options(modules));
test('analytics is opt-in, no dependencies or default tracking',()=>{
  const core=render(),analytics=render('analytics');
  assert.ok(!core.has('apps/api/migrations/0010_usage_analytics.sql'));
  assert.doesNotMatch(core.get('apps/api/src/app.ts').toString(),/trackSuccess/);
  assert.deepEqual(core.get('package-lock.json'),analytics.get('package-lock.json'));
  assert.match(analytics.get('apps/api/src/app.ts').toString(),/api\/app\/admin\/analytics/);
  assert.match(analytics.get('apps/web/src/features/workspace/WorkspaceShell.tsx').toString(),/item.route!=='analytics'/);
  assert.match(analytics.get('apps/api/src/features/analytics/store.ts').toString(),/WITH authorized AS/);
});
test('analytics composes with all modules and follows earlier optional migrations',()=>{
  const all='analytics,api-keys,storage,notifications,feature-flags,pwa,storybook';
  const reordered='storybook,pwa,feature-flags,notifications,storage,api-keys,analytics';
  const combo=render(all);
  assert.deepEqual(generationReport(options(all),combo),generationReport(options(reordered),render(reordered)));
  const native=combo.get('tests/auth-local.test.ts').toString();
  assert.match(native,/await migrate\(db,\['0007_notification_reads.sql'\]\);\n  await migrate\(db,\['0008_private_storage.sql'\]\);\n  await migrate\(db,\['0009_api_keys.sql'\]\);\n  await migrate\(db,\['0010_usage_analytics.sql'\]\);/);
  assert.match(combo.get('apps/web/src/app/App.tsx').toString(),/case 'analytics':return restrictedAdmin/);
});
