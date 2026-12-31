import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync,readdirSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseCreation,completeCreation } from '../dist/create-options.js';
import { promptCreation } from '../dist/interactive.js';
import { moduleManifest } from '../dist/modules.js';
const optionalCount=Object.keys(moduleManifest).length-1;
import { renderProject,generationReport } from '../dist/generation.js';

const packageRoot=fileURLToPath(new URL('../',import.meta.url));
const cli=join(packageRoot,'dist','cli.js');
function questions(answers){
  const labels=[];
  return {labels,ask:async label=>{
    labels.push(label);
    assert.ok(answers.length,'Unexpected prompt');
    return answers.shift();
  }};
}
test('interactive selections and flags render exactly the same deterministic plan',async()=>{
  const prompts=questions(['my-app','yes',...Array(optionalCount).fill('no')]);
  const interactive=await promptCreation(parseCreation(['--interactive','--dry-run','--json']),prompts.ask);
  const noninteractive=completeCreation(parseCreation(['my-app','--storybook','--no-install','--yes','--dry-run','--json']));
  assert.deepEqual(interactive,noninteractive);
  assert.deepEqual(generationReport(interactive,renderProject(packageRoot,interactive)),generationReport(noninteractive,renderProject(packageRoot,noninteractive)));
  assert.equal(prompts.labels.length,optionalCount+2);
});
test('preset values are not prompted and create requires explicit confirmation',async()=>{
  const prompts=questions(['yes']);
  const input=parseCreation(['my-app','--interactive','--storybook','--no-install']);
  const selected=await promptCreation(input,prompts.ask);
  assert.deepEqual(selected,completeCreation(parseCreation(['my-app','--storybook','--no-install'])));
  assert.deepEqual(prompts.labels,['Create my-app now? [y/N] ']);
  for(const answer of ['','no','invalid']){
    await assert.rejects(promptCreation(input,questions([answer]).ask),/cancelled|Answer yes or no/);
  }
});
test('defaults and invalid answers use the same validated choices',async()=>{
  const selected=await promptCreation(parseCreation(['--interactive','--dry-run']),questions(['sample-app',...Array(optionalCount+1).fill('')]).ask);
  assert.deepEqual(selected,completeCreation(parseCreation(['sample-app','--dry-run'])));
  await assert.rejects(promptCreation(parseCreation(['--interactive','--dry-run']),questions(['../escape']).ask),/project name/);
  await assert.rejects(promptCreation(parseCreation(['--interactive','--dry-run']),questions(['sample-app','maybe']).ask),/Answer yes or no/);
  assert.throws(()=>parseCreation(['sample-app','--interactive','--yes']),/mutually exclusive/);
});
test('non-TTY automation fails immediately rather than waiting or creating files',t=>{
  const dir=mkdtempSync(join(tmpdir(),'full-saas-interactive-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const result=spawnSync(process.execPath,[cli,'create','sample-app','--interactive','--no-install'],{cwd:dir,encoding:'utf8',input:'yes\n',timeout:3000});
  assert.equal(result.status,1,result.stderr);
  assert.match(result.stderr,/requires a terminal/);
  assert.deepEqual(readdirSync(dir),[]);
});
