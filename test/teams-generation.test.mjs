import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { completeCreation,parseCreation } from '../dist/create-options.js';
import { renderProject,generationReport } from '../dist/generation.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const options=modules=>completeCreation(parseCreation(['sample-app','--no-install',...(modules?['--modules',modules]:[])]));
const render=modules=>renderProject(root,options(modules));
test('teams is opt-in and resolves the explicit tenant dependency',()=>{
  const core=render(),selected=render('teams');
  assert.deepEqual(options('teams').modules,['core','multi-tenant','teams']);
  assert.ok(!core.has('apps/api/migrations/0014_team_invites.sql'));
  assert.deepEqual(core.get('package-lock.json'),selected.get('package-lock.json'));
  assert.match(selected.get('apps/api/src/app.ts').toString(),/api\/app\/team\/accept/);
  assert.match(selected.get('apps/api/migrations/0014_team_invites.sql').toString(),/app_team_invite_accept AFTER UPDATE/);
  assert.match(selected.get('apps/web/src/features/tenants/TenantsPanel.tsx').toString(),/state.data.tenant.role==='owner'&&<TeamsPanel/);
});
test('teams composes with other opt-ins and requires its tenant migration first',()=>{
  const all='teams,google,webhooks,analytics,api-keys,storage,notifications,feature-flags,pwa,storybook';
  const order='storybook,pwa,feature-flags,notifications,storage,api-keys,analytics,webhooks,google,multi-tenant,teams';
  const combo=render(all);
  assert.deepEqual(generationReport(options(all),combo),generationReport(options(order),render(order)));
  assert.match(combo.get('tests/auth-local.test.ts').toString(),/await migrate\(db,\['0013_tenant_isolation.sql'\]\);\n  await migrate\(db,\['0014_team_invites.sql'\]\);/);
  assert.match(combo.get('tests/tenant-fixtures.ts').toString(),/api\/app\/team\/accept/);
});
