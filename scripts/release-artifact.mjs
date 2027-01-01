import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync,statSync } from 'node:fs';
import { basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const versionPattern=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u;
const shaPattern=/^[a-f0-9]{40}$/u;
const digestPattern=/^[a-f0-9]{64}$/u;
const maxArtifactBytes=10*1024*1024;

export function describeArtifact(file,version,sourceSha){
  assert.ok(typeof version==='string'&&versionPattern.test(version),'Expected stable release version');
  assert.ok(typeof sourceSha==='string'&&shaPattern.test(sourceSha),'Expected exact reviewed source SHA');
  assert.equal(basename(file),'full-saas-'+version+'.tgz','Unexpected tarball name');
  const stats=statSync(file);
  assert.ok(stats.isFile()&&stats.size>0&&stats.size<=maxArtifactBytes,'Unexpected tarball size');
  const bytes=readFileSync(file);
  const metadata=JSON.parse(execFileSync('tar',['-xOzf',file,'package/package.json'],{encoding:'utf8',maxBuffer:64*1024,stdio:['ignore','pipe','pipe']}));
  assert.equal(metadata.name,'full-saas','Unexpected packaged name');
  assert.equal(metadata.version,version,'Packaged version differs from approved version');
  return {schemaVersion:1,package:'full-saas',version,sourceSha,file:basename(file),bytes:bytes.length,
    sha256:createHash('sha256').update(bytes).digest('hex'),integrity:'sha512-'+createHash('sha512').update(bytes).digest('base64')};
}
export function verifyArtifact(file,version,sourceSha,manifest,expectedDigest){
  assert.ok(typeof expectedDigest==='string'&&digestPattern.test(expectedDigest),'Expected tested artifact digest');
  const actual=describeArtifact(file,version,sourceSha);
  assert.deepEqual(manifest,actual,'Artifact manifest differs from actual tarball');
  assert.equal(actual.sha256,expectedDigest,'Artifact differs from the tested tarball');
  return actual;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const [mode,file,manifestPath]=process.argv.slice(2);
    const {RELEASE_VERSION,RELEASE_SOURCE_SHA,RELEASE_TESTED_SHA256}=process.env;
    if(mode==='describe'&&file&&!manifestPath)console.log(JSON.stringify(describeArtifact(file,RELEASE_VERSION,RELEASE_SOURCE_SHA),null,2));
    else if(mode==='verify'&&file&&manifestPath)verifyArtifact(file,RELEASE_VERSION,RELEASE_SOURCE_SHA,JSON.parse(readFileSync(manifestPath,'utf8')),RELEASE_TESTED_SHA256);
    else throw Error('Usage: release-artifact.mjs describe <tarball> | verify <tarball> <manifest>');
  }catch{console.error('Release artifact validation failed. Check the reviewed version, exact commit and tested digest.');process.exitCode=1}
}
