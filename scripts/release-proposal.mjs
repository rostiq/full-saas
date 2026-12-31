import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const maxCommits=200;
const shaPattern=/^[a-f0-9]{40}$/u;
const versionPattern=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u;
const priorities={none:0,patch:1,minor:2,major:3};
class ProposalError extends Error {}
function git(cwd,...args){
  try{return execFileSync('git',args,{cwd,encoding:'utf8',maxBuffer:2*1024*1024,stdio:['ignore','pipe','pipe']})}
  catch{throw new ProposalError('Git history or repository metadata could not be read.')}
}
function versionOf(cwd,sha){
  let version;
  try{version=JSON.parse(git(cwd,'show',sha+':package.json')).version}catch{throw new ProposalError('Package version is missing or invalid.')}
  if(typeof version!=='string'||!versionPattern.test(version)||!version.split('.').map(Number).every(Number.isSafeInteger)){
    throw new ProposalError('A stable major.minor.patch package version is required.');
  }
  return version;
}
function classify(subject,body){
  const conventional=/^(feat|fix|perf|revert|refactor|docs|chore|build|ci|test)(?:\([^\r\n)]+\))?(!)?:\s+/u.exec(subject);
  if(conventional?.[2]||/(?:^|\n)BREAKING[ -]CHANGE:/u.test(body))return {kind:'breaking',bump:'major'};
  const kind=conventional?.[1]??'unclassified';
  if(kind==='feat')return {kind,bump:'minor'};
  if(['fix','perf','revert'].includes(kind))return {kind,bump:'patch'};
  return {kind,bump:'none'};
}
function nextVersion(version,bump){
  const [major,minor,patch]=version.split('.').map(Number);
  if(bump==='none')return null;
  const next=bump==='major'?[major+1,0,0]:bump==='minor'?[major,minor+1,0]:[major,minor,patch+1];
  if(!next.every(Number.isSafeInteger))throw new ProposalError('Suggested version is out of range.');
  return next.join('.');
}
function commitsSince(cwd,base){
  const raw=git(cwd,'log','--first-parent','-z','--format=%H%x00%s%x00%b',base+'..HEAD');
  if(!raw)return [];
  const fields=raw.split('\0');
  if(fields.pop()!==''||fields.length%3!==0)throw new ProposalError('Commit metadata could not be parsed.');
  const commits=[];
  for(let index=0;index<fields.length;index+=3){
    const [sha,subject,body]=fields.slice(index,index+3);
    if(!shaPattern.test(sha))throw new ProposalError('Commit metadata is invalid.');
    const {kind,bump}=classify(subject,body);
    // Untrusted subjects are data only and bounded; never include full commit bodies.
    const title=Array.from(subject.replace(/[\u0000-\u001f\u007f]/gu,' ')).slice(0,160).join('');
    commits.push({sha,title,kind,bump});
  }
  return commits;
}
export function buildReleaseProposal(cwd,base){
  if(typeof base!=='string'||!shaPattern.test(base))throw new ProposalError('Specify an exact reviewed 40-character lowercase baseline commit SHA.');
  if(git(cwd,'rev-parse','--is-shallow-repository').trim()!=='false')throw new ProposalError('A complete Git history is required.');
  const head=git(cwd,'rev-parse','HEAD').trim();
  const ancestry=git(cwd,'rev-list','--first-parent','--max-count='+String(maxCommits+1),'HEAD').trim().split('\n');
  if(!ancestry.includes(base))throw new ProposalError('Baseline must be on the current first-parent history within 200 commits.');
  const version=versionOf(cwd,head);
  if(versionOf(cwd,base)!==version)throw new ProposalError('Baseline and current committed package versions differ; review the release history first.');
  const commits=commitsSince(cwd,base);
  const bump=commits.reduce((maximum,commit)=>priorities[commit.bump]>priorities[maximum]?commit.bump:maximum,'none');
  return {schemaVersion:1,baseline:base,head,currentVersion:version,suggestedVersion:nextVersion(version,bump),
    reviewRequired:true,publishAuthorized:false,unclassified:commits.filter(commit=>commit.kind==='unclassified').length,commits};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(process.argv.length!==4||process.argv[2]!=='--base')throw new ProposalError('Usage: node scripts/release-proposal.mjs --base <reviewed-commit-sha>');
    console.log(JSON.stringify(buildReleaseProposal(process.cwd(),process.argv[3]),null,2));
  }catch(error){
    console.error(error instanceof ProposalError?error.message:'Release proposal could not be generated.');
    process.exitCode=1;
  }
}
