import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,mkdirSync,writeFileSync,appendFileSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { describeArtifact,verifyArtifact } from '../scripts/release-artifact.mjs';

test('release manifest binds the actual packed bytes, version and reviewed source',()=>{
  const root=mkdtempSync(join(tmpdir(),'full-saas-artifact-proof-'));
  try{
    mkdirSync(join(root,'package'));
    writeFileSync(join(root,'package','package.json'),JSON.stringify({name:'full-saas',version:'1.0.0'}));
    const file=join(root,'full-saas-1.0.0.tgz'),sha='a'.repeat(40);
    execFileSync('tar',['-czf',file,'-C',root,'package']);
    const manifest=describeArtifact(file,'1.0.0',sha);
    assert.equal(manifest.sha256.length,64);
    assert.match(manifest.integrity,/^sha512-/u);
    assert.deepEqual(verifyArtifact(file,'1.0.0',sha,manifest,manifest.sha256),manifest);
    assert.throws(()=>verifyArtifact(file,'1.0.0','b'.repeat(40),manifest,manifest.sha256));
    assert.throws(()=>verifyArtifact(file,'1.0.0',sha,{...manifest,bytes:manifest.bytes+1},manifest.sha256));
    assert.throws(()=>verifyArtifact(file,'1.0.0',sha,manifest,'c'.repeat(64)));
    assert.throws(()=>describeArtifact(file,'1.0.1',sha));
    assert.throws(()=>describeArtifact(file,'1.0.0','not-a-sha'));
    appendFileSync(file,Buffer.from([0]));
    assert.throws(()=>verifyArtifact(file,'1.0.0',sha,manifest,manifest.sha256));
    const changed=describeArtifact(file,'1.0.0',sha);
    assert.throws(()=>verifyArtifact(file,'1.0.0',sha,changed,manifest.sha256));
  }finally{rmSync(root,{recursive:true,force:true})}
});
