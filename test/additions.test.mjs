import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,readdirSync,rmSync,symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const cli=fileURLToPath(new URL('../dist/cli.js',import.meta.url));
const run=(cwd,...args)=>spawnSync(process.execPath,[cli,...args],{cwd,encoding:'utf8'});
function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'full-saas-add-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  writeFileSync(join(root,'package.json'),JSON.stringify({scripts:{verify:'synthetic', 'test:e2e':'synthetic'}}));
  writeFileSync(join(root,'package-lock.json'),JSON.stringify({lockfileVersion:3,packages:{}}));
  return root;
}
test('CI add plans all three required files without executing project code and is idempotent',t=>{
  const root=fixture(t);
  const plan=run(root,'add','ci','--dry-run','--json');
  assert.equal(plan.status,0,plan.stderr);
  const result=JSON.parse(plan.stdout);
  assert.equal(result.canApply,true);
  assert.equal(result.kind,'workflow');
  assert.deepEqual(result.files.map(file=>file.status),['create','create','create']);
  assert.deepEqual(readdirSync(root).sort(),['package-lock.json','package.json']);
  assert.equal(run(root,'add','ci','--yes').status,0);
  for(const file of result.files)assert.ok(existsSync(join(root,file.path)));
  assert.match(readFileSync(join(root,'.github/workflows/ci.yml'),'utf8'),/scripts\/security-gate.sh/);
  const repeat=run(root,'add','ci','--dry-run','--json');
  assert.equal(repeat.status,0);
  assert.deepEqual(JSON.parse(repeat.stdout).files.map(file=>file.status),['unchanged','unchanged','unchanged']);
  assert.equal(run(root,'add','ci').status,0);
});
test('one incompatible path preflights all files and preserves everything',t=>{
  const root=fixture(t);
  mkdirSync(join(root,'scripts'));writeFileSync(join(root,'scripts/security-gate.sh'),'custom protected file');
  const plan=run(root,'add','ci','--dry-run','--json');
  assert.equal(plan.status,1);
  assert.equal(JSON.parse(plan.stdout).canApply,false);
  assert.equal(JSON.parse(plan.stdout).files[2].status,'conflict');
  assert.notEqual(run(root,'add','ci').status,0);
  assert.equal(readFileSync(join(root,'scripts/security-gate.sh'),'utf8'),'custom protected file');
  assert.equal(existsSync(join(root,'scripts/check-format.mjs')),false);
  assert.equal(existsSync(join(root,'.github')),false);
});
test('unsafe symlink and incompatible CI project fail before any writes',t=>{
  const root=fixture(t);
  if(process.platform!=='win32'){
    const outside=join(root,'other');mkdirSync(outside);
    symlinkSync(outside,join(root,'scripts'));
    assert.notEqual(run(root,'add','ci').status,0);
    assert.deepEqual(readdirSync(outside),[]);
    assert.equal(existsSync(join(root,'.github')),false);
  }
  writeFileSync(join(root,'package-lock.json'),'invalid');
  assert.notEqual(run(root,'add','ci','--dry-run').status,0);
  assert.equal(existsSync(join(root,'.github')),false);
});
test('special files are rejected without blocking on a read',t=>{
  if(process.platform==='win32'){t.skip('FIFO proof is POSIX-only');return}
  const root=fixture(t);
  mkdirSync(join(root,'scripts'));
  const fifo=join(root,'scripts','security-gate.sh');
  const made=spawnSync('mkfifo',[fifo]);
  if(made.error||made.status!==0){t.skip('mkfifo unavailable');return}
  const result=spawnSync(process.execPath,[cli,'add','ci'],{cwd:root,encoding:'utf8',timeout:3000});
  assert.equal(result.status,1);
  assert.equal(result.error,undefined);
  assert.equal(existsSync(join(root,'.github')),false);
  assert.equal(existsSync(join(root,'scripts/check-format.mjs')),false);
});
test('checklists are explicit, repeatable and never overwrite modified docs',t=>{
  const root=fixture(t);
  for(const module of ['auth','billing']){
    const plan=run(root,'add',module,'--dry-run','--json');
    assert.equal(plan.status,0);
    assert.equal(JSON.parse(plan.stdout).kind,'checklist');
    assert.equal(existsSync(join(root,'docs',module+'-integration.md')),false);
    assert.match(run(root,'add',module).stdout,/checklist only/);
    assert.equal(run(root,'add',module).status,0);
    const file=join(root,'docs',module+'-integration.md');
    writeFileSync(file,'user document');
    assert.notEqual(run(root,'add',module).status,0);
    assert.equal(readFileSync(file,'utf8'),'user document');
  }
  for(const args of [['add','ci','--json'],['add','ci','--yes','--yes'],['add','unknown'],['add','storybook']]){
    assert.notEqual(run(root,...args).status,0);
  }
});
