import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync, mkdirSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), 'full-saas-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function run(cwd, ...args) { return spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8' }); }
test('scaffolds the complete starter without install', t => {
  const dir = sandbox(t);
  const result = run(dir, 'sample-app', '--no-install');
  assert.equal(result.status, 0, result.stderr);
  const root = join(dir, 'sample-app');
  for (const path of ['package.json','package-lock.json','.gitignore','.github/workflows/ci.yml','.agents/skills/modern-saas-developer/SKILL.md','apps/web/src/app/App.tsx','apps/api/wrangler.jsonc','packages/ui/src/index.ts','scripts/check-format.mjs','scripts/security-gate.sh','scripts/local-restore-proof.mjs','scripts/check-stage-config.mjs','scripts/check-readiness.mjs','.github/workflows/monitor.yml','AGENTS.md']) assert.ok(existsSync(join(root,path)), path);
  assert.equal(JSON.parse(readFileSync(join(root,'package.json'),'utf8')).name,'sample-app');
  assert.equal(JSON.parse(readFileSync(join(root,'package-lock.json'),'utf8')).name,'sample-app');
  assert.ok(readFileSync(join(root,'apps/api/wrangler.jsonc'),'utf8').includes('sample-app-staging'));
  assert.equal(run(root,'doctor').status,0);
  const workflow=readFileSync(join(root,'.github/workflows/ci.yml'),'utf8');
  assert.match(workflow,/needs: \[quality, e2e, security\]/);
  assert.match(workflow,/test "\$SECURITY" = success/);
  assert.match(workflow,/fetch-depth: 0/);
  const stage=readFileSync(join(root,'.github/workflows/staging.yml'),'utf8');
  assert.match(stage,/head_repository.full_name == github.repository/);
  assert.ok(stage.indexOf('node scripts/check-stage-config.mjs')<stage.indexOf('migrations apply DB --env staging --remote'));
  assert.ok(stage.indexOf('Reject a superseded staging revision')<stage.indexOf('migrations apply DB --env staging --remote'));
  assert.match(stage,/node scripts\/check-readiness.mjs/);
  const monitor=readFileSync(join(root,'.github/workflows/monitor.yml'),'utf8');
  assert.match(monitor,/ENABLE_MONITORING == 'true'/);
  assert.match(monitor,/contents: read/);
  assert.doesNotMatch(monitor,/secrets\.|contents: write|issues: write|wrangler/);

  assert.equal(existsSync(join(root,'apps/web/.storybook')),false);
  assert.equal(JSON.parse(readFileSync(join(root,'apps/web/package.json'),'utf8')).devDependencies.storybook,undefined);
  assert.equal(JSON.parse(readFileSync(join(root,'package-lock.json'),'utf8')).packages['node_modules/storybook'],undefined);
});
test('scaffolds opt-in Storybook with the locked dependencies and quality build', t => {
  const dir = sandbox(t);
  const result = run(dir, 'create', 'catalog-app', '--storybook', '--no-install');
  assert.equal(result.status, 0, result.stderr);
  const root = join(dir, 'catalog-app');
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const web = JSON.parse(readFileSync(join(root, 'apps/web/package.json'), 'utf8'));
  const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
  assert.match(manifest.scripts.verify, /npm run build:storybook$/);
  assert.ok(manifest.scripts.storybook);
  assert.equal(lock.name, 'catalog-app');
  assert.deepEqual(lock.packages['apps/web'].devDependencies, web.devDependencies);
  assert.equal(lock.packages['node_modules/storybook'].version, web.devDependencies.storybook);
  for (const path of ['apps/web/.storybook/main.ts', 'apps/web/.storybook/preview.ts', 'apps/web/src/stories/Button.stories.tsx', 'apps/web/src/stories/Card.stories.tsx', 'apps/web/src/stories/StatusBadge.stories.tsx', 'docs/storybook.md']) assert.ok(existsSync(join(root, path)), path);
  assert.match(readFileSync(join(root, '.gitignore'), 'utf8'), /storybook-static/);
  assert.notEqual(run(dir, 'invalid-app', '--storybook', '--storybook').status, 0);
});
test('refuses traversal, reserved names, flags and existing destination', t => {
  const dir = sandbox(t);
  mkdirSync(join(dir,'already'));
  writeFileSync(join(dir,'already','data'),'keep');
  for (const name of ['../outside','already','--bad','node_modules','123']) assert.notEqual(run(dir,name,'--no-install').status,0,name);
  assert.equal(readFileSync(join(dir,'already','data'),'utf8'),'keep');
});
test('init and update preserve existing instructions and modifications', t => {
  const dir = sandbox(t);
  writeFileSync(join(dir,'AGENTS.md'),'Custom instructions');
  assert.equal(run(dir,'init').status,0);
  assert.equal(readFileSync(join(dir,'AGENTS.md'),'utf8'),'Custom instructions');
  const skill = join(dir,'.agents/skills/modern-saas-developer/SKILL.md');
  writeFileSync(skill,'Custom skill');
  const result = run(dir,'update');
  assert.notEqual(result.status,0);
  assert.equal(readFileSync(skill,'utf8'),'Custom skill');
});
test('init refuses a symlink that could escape project root', t => {
  const root = sandbox(t);
  const outside = sandbox(t);
  if (process.platform === 'win32') { t.skip('symlink setup may require privileges'); return; }
  symlinkSync(outside,join(root,'.agents'));
  assert.notEqual(run(root,'init').status,0);
  assert.equal(existsSync(join(outside,'skills')),false);
});
test('export and add preserve user files', t => {
  const root = sandbox(t);
  writeFileSync(join(root,'CLAUDE.md'),'Existing Claude');
  assert.equal(run(root,'export','claude').status,0);
  assert.equal(readFileSync(join(root,'CLAUDE.md'),'utf8'),'Existing Claude');
  assert.equal(run(root,'add','billing').status,0);
  assert.match(readFileSync(join(root,'docs/billing-integration.md'),'utf8'),/No payment code was enabled/);
  assert.notEqual(run(root,'add','unknown').status,0);
});
test('doctor and verify do not pass incomplete projects', t => {
  const root = sandbox(t);
  writeFileSync(join(root,'package.json'),'{"name":"incomplete"}');
  assert.notEqual(run(root,'doctor').status,0);
  assert.notEqual(run(root,'verify').status,0);
});

test('formatting check detects tracked malformed text without rewriting or exposing contents',t=>{
  const dir=sandbox(t);
  assert.equal(spawnSync('git',['init','-q'],{cwd:dir}).status,0);
  const file=join(dir,'source.ts');
  writeFileSync(file,'const answer = 42;\n');
  assert.equal(spawnSync('git',['add','source.ts'],{cwd:dir}).status,0);
  const checker=fileURLToPath(new URL('../templates/starter/scripts/check-format.mjs',import.meta.url));
  const check=()=>spawnSync(process.execPath,[checker,dir],{encoding:'utf8'});
  assert.equal(check().status,0);
  const malformed='const synthetic = "not a secret";  \r\n';
  writeFileSync(file,malformed);
  const result=check();
  assert.equal(result.status,1);
  assert.match(result.stderr,/source\.ts/);
  assert.doesNotMatch(result.stderr,/not a secret/);
  assert.equal(readFileSync(file,'utf8'),malformed);
});
