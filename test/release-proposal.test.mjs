import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync,writeFileSync,rmSync,readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync,spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildReleaseProposal } from '../scripts/release-proposal.mjs';

const cli=fileURLToPath(new URL('../scripts/release-proposal.mjs',import.meta.url));
function fixture(t){
  const cwd=mkdtempSync(join(tmpdir(),'full-saas-release-proposal-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
  git('init','-q');
  git('config','user.name','Synthetic Fixture');
  git('config','user.email','fixture@example.invalid');
  writeFileSync(join(cwd,'package.json'),'{"name":"synthetic","version":"0.1.0"}\n');
  git('add','package.json');git('commit','-qm','chore: baseline');
  return {cwd,git,base:git('rev-parse','HEAD')};
}
test('release proposal reads exact commits, classifies changes and never writes',t=>{
  const {cwd,git,base}=fixture(t);
  git('commit','--allow-empty','-qm','feat: new feature');
  git('commit','--allow-empty','-qm','fix: correction','-m','Synthetic private body should not be emitted.');
  git('commit','--allow-empty','-qm','Nonconventional change');
  const head=git('rev-parse','HEAD');
  writeFileSync(join(cwd,'package.json'),'{"name":"synthetic","version":"9.9.9"}\n');
  const status=git('status','--porcelain'),tagList=git('tag','--list');
  const proposal=buildReleaseProposal(cwd,base);
  assert.equal(proposal.head,head);assert.equal(proposal.currentVersion,'0.1.0');
  assert.equal(proposal.suggestedVersion,'0.2.0');assert.equal(proposal.unclassified,1);
  assert.equal(proposal.reviewRequired,true);assert.equal(proposal.publishAuthorized,false);
  assert.equal(proposal.commits.length,3);assert.doesNotMatch(JSON.stringify(proposal),/Synthetic private body/);
  assert.equal(git('rev-parse','HEAD'),head);assert.equal(git('status','--porcelain'),status);assert.equal(git('tag','--list'),tagList);
});
test('breaking changes override ordinary bumps and invalid or ambiguous baselines fail closed',t=>{
  const {cwd,git,base}=fixture(t);
  assert.equal(buildReleaseProposal(cwd,base).suggestedVersion,null);
  git('commit','--allow-empty','-qm','fix: correction');
  assert.equal(buildReleaseProposal(cwd,base).suggestedVersion,'0.1.1');
  git('commit','--allow-empty','-qm','refactor: interface','-m','BREAKING CHANGE: incompatible synthetic change');
  assert.equal(buildReleaseProposal(cwd,base).suggestedVersion,'1.0.0');
  assert.throws(()=>buildReleaseProposal(cwd,'--all'),/exact reviewed/);
  assert.throws(()=>buildReleaseProposal(cwd,'0'.repeat(40)),/first-parent/);
  writeFileSync(join(cwd,'package.json'),'{"name":"synthetic","version":"0.2.0"}\n');
  git('add','package.json');git('commit','-qm','chore: bump');
  assert.throws(()=>buildReleaseProposal(cwd,base),/versions differ/);
  const result=spawnSync(process.execPath,[cli,'--base','--all'],{cwd,encoding:'utf8'});
  assert.equal(result.status,1);assert.equal(result.stdout,'');
});

test('proposal workflow is manual and read-only, with no release or publication actions',()=>{
  const workflow=readFileSync(new URL('../.github/workflows/release-proposal.yml',import.meta.url),'utf8');
  assert.match(workflow,/workflow_dispatch:/u);
  assert.match(workflow,/permissions:\s*\n\s+contents: read/u);
  assert.doesNotMatch(workflow,/contents: write|pull-requests: write|id-token: write|npm publish|git (?:push|tag)|release-please-action@/u);
  assert.match(workflow,/refs\/heads\/main/u);
  assert.match(workflow,/retention-days: 1/u);
});
