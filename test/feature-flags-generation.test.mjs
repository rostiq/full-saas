import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderProject,generationReport } from '../dist/generation.js';
import { completeCreation,parseCreation } from '../dist/create-options.js';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const options=modules=>completeCreation(parseCreation(['sample-app','--no-install',...(modules?['--modules',modules]:[])]));
const render=modules=>renderProject(root,options(modules));
test('feature flags are real opt-in with unchanged core lock and verified-summary reuse',()=>{
  const core=render(),flags=render('feature-flags');
  const summary='apps/api/src/features/workspace/summary.ts';
  assert.ok(!core.has('packages/contracts/src/feature-flags.ts'));
  assert.doesNotMatch(core.get(summary).toString(),/featureFlags/);
  assert.deepEqual(core.get('package-lock.json'),flags.get('package-lock.json'));
  assert.match(flags.get(summary).toString(),/featureFlags:resolveFeatureFlags\(env\?\.FULL_SAAS_FEATURE_FLAGS\)/);
  assert.match(flags.get(summary).toString(),/verifiedSessionPredicate/);
  assert.match(flags.get('apps/web/src/features/workspace/WorkspaceShell.tsx').toString(),/featureFlags.workspaceTips&&<WorkspaceTips/);
  assert.match(flags.get('tests/auth-local.test.ts').toString(),/enabledSummary.canAdmin\).toBe\(false\)/);
});
test('actual feature flags, PWA and Storybook combine in any declared order without lock changes',()=>{
  const combo=render('feature-flags,pwa,storybook'),catalog=render('storybook');
  assert.deepEqual(combo.get('package-lock.json'),catalog.get('package-lock.json'));
  assert.ok(combo.has('apps/web/src/features/flags/WorkspaceTips.tsx'));
  assert.ok(combo.has('apps/web/public/pwa-sw.js'));
  assert.ok(combo.has('apps/web/.storybook/main.ts'));
  const first=generationReport(options('feature-flags,pwa,storybook'),combo);
  const second=generationReport(options('storybook,feature-flags,pwa'),render('storybook,pwa,feature-flags'));
  assert.deepEqual(first,second);
});
