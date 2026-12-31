import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { completeCreation,parseCreation } from '../dist/create-options.js';
import { renderProject,generationReport } from '../dist/generation.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const options=modules=>completeCreation(parseCreation(['sample-app','--no-install',...(modules?['--modules',modules]:[])]));
const render=modules=>renderProject(root,options(modules));
test('approval is opt-in and reuses the existing audited access model',()=>{
  const core=render(),selected=render('approval');
  assert.ok(!core.has('apps/api/migrations/0015_admin_approval.sql'));
  assert.deepEqual(core.get('package-lock.json'),selected.get('package-lock.json'));
  const migration=selected.get('apps/api/migrations/0015_admin_approval.sql').toString();
  assert.match(migration,/VALUES\(NEW.id,'suspended'\)/);
  assert.match(migration,/account approval required/);
  assert.match(selected.get('apps/web/src/features/admin/DirectoryControls.tsx').toString(),/accountStateLabel\(row,copy\)/);
});
test('approval composes after prior optional SQL modules and preserves explicit bootstrap test',()=>{
  const all='approval,teams,google,webhooks,analytics,api-keys,storage,notifications,feature-flags,pwa,storybook';
  const order='storybook,pwa,feature-flags,notifications,storage,api-keys,analytics,webhooks,google,multi-tenant,teams,approval';
  const combo=render(all);
  assert.deepEqual(generationReport(options(all),combo),generationReport(options(order),render(order)));
  assert.match(combo.get('tests/auth-local.test.ts').toString(),/await migrate\(db,\['0014_team_invites.sql'\]\);\n  await migrate\(db,\['0015_admin_approval.sql'\]\);/);
  assert.match(combo.get('tests/google-fixtures.ts').toString(),/approvePendingGoogleFixture/);
});
