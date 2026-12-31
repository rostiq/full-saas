import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { completeCreation,parseCreation } from '../dist/create-options.js';
import { renderProject,generationReport } from '../dist/generation.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const options=modules=>completeCreation(parseCreation(['sample-app','--no-install',...(modules?['--modules',modules]:[])]));
const render=modules=>renderProject(root,options(modules));
test('API key module alone adds independent guarded token route and digest migration without dependency changes',()=>{
  const core=render(),keys=render('api-keys');
  assert.ok(!core.has('apps/api/migrations/0009_api_keys.sql'));
  assert.deepEqual(core.get('package-lock.json'),keys.get('package-lock.json'));
  assert.match(keys.get('apps/api/src/app.ts').toString(),/api\/token\/profile/);
  assert.match(keys.get('apps/api/migrations/0009_api_keys.sql').toString(),/key_digest TEXT NOT NULL UNIQUE/);
  assert.match(keys.get('apps/web/src/app/App.tsx').toString(),/case 'apiKeys':return <ApiKeysPanel/);
});
test('all optional SQL modules compose in migration order and owner-file behavior is preserved',()=>{
  const all='api-keys,storage,notifications,feature-flags,pwa,storybook';
  const alt='storybook,api-keys,pwa,feature-flags,storage,notifications';
  const combo=render(all);
  assert.deepEqual(generationReport(options(all),combo),generationReport(options(alt),render(alt)));
  assert.deepEqual(combo.get('package-lock.json'),render('storybook').get('package-lock.json'));
  const native=combo.get('tests/auth-local.test.ts').toString();
  assert.match(native,/await migrate\(db,\['0007_notification_reads.sql'\]\);\n  await migrate\(db,\['0008_private_storage.sql'\]\);\n  await migrate\(db,\['0009_api_keys.sql'\]\);/);
  assert.match(combo.get('apps/web/src/app/App.tsx').toString(),/case 'storage':return <StoragePanel/);
  assert.match(combo.get('apps/web/src/app/App.tsx').toString(),/case 'notifications':return <NotificationPanel/);
});
