import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { completeCreation,parseCreation } from '../dist/create-options.js';
import { renderProject,generationReport } from '../dist/generation.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const options=modules=>completeCreation(parseCreation(['sample-app','--no-install',...(modules?['--modules',modules]:[])]));
const render=modules=>renderProject(root,options(modules));
test('notification center is real opt-in with local migration, scoped routes and unchanged dependency lock',()=>{
  const core=render(),notifications=render('notifications');
  assert.ok(!core.has('apps/api/migrations/0007_notification_reads.sql'));
  assert.ok(!core.has('apps/web/src/features/notifications/NotificationPanel.tsx'));
  assert.deepEqual(core.get('package-lock.json'),notifications.get('package-lock.json'));
  assert.ok(notifications.has('apps/api/migrations/0007_notification_reads.sql'));
  assert.match(notifications.get('apps/api/src/app.ts').toString(),/notifications\/query/);
  assert.match(notifications.get('apps/web/src/features/workspace/location.ts').toString(),/app\/notifications/);
  assert.match(notifications.get('scripts/local-restore-proof.mjs').toString(),/row.readReceipts!==1/);
});
test('all current optional modules compose deterministically, without replacing package dependencies',()=>{
  const modules='notifications,feature-flags,pwa,storybook';
  const plan=generationReport(options(modules),render(modules));
  const alternative='storybook,pwa,notifications,feature-flags';
  assert.deepEqual(generationReport(options(alternative),render(alternative)),plan);
  assert.deepEqual(render(modules).get('package-lock.json'),render('storybook').get('package-lock.json'));
  assert.ok(plan.files.some(file=>file.path.includes('pwa-sw.js')));
  assert.ok(plan.files.some(file=>file.path.includes('WorkspaceTips')));
  assert.ok(plan.files.some(file=>file.path.includes('NotificationPanel')));
});
