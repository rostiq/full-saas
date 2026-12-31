import { mkdtempSync,mkdirSync,writeFileSync,chmodSync,statSync,rmSync,readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join,resolve,dirname } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { hashPassword,verifyPassword } from 'better-auth/crypto';

class ProofFailure extends Error {}
const root=fileURLToPath(new URL('..',import.meta.url));
const require=createRequire(new URL('../apps/api/package.json',import.meta.url));
const wrangler=resolve(dirname(require.resolve('wrangler/package.json')),'bin/wrangler.js');
const migrations=join(root,'apps/api/migrations');
const migrationCount=readdirSync(migrations).filter(name=>/^\d+_.+\.sql$/u.test(name)).length;
const allowedEnvironment=new Set(['PATH','Path','HOME','USERPROFILE','TMP','TEMP','TMPDIR','SYSTEMROOT','SystemRoot','XDG_CONFIG_HOME','XDG_CACHE_HOME','LANG','LC_ALL']);
const env={...Object.fromEntries(Object.entries(process.env).filter(([key])=>allowedEnvironment.has(key))),WRANGLER_SEND_METRICS:'false'};

function config(directory,kind){
  mkdirSync(directory);
  const name='full-saas-restore-proof-'+kind;
  const file=join(directory,'wrangler.json');
  writeFileSync(file,JSON.stringify({name,compatibility_date:'2026-12-29',d1_databases:[
    {binding:'DB',database_name:name,database_id:randomUUID(),migrations_dir:migrations},
  ]}),{mode:0o600,flag:'wx'});
  return {directory,file};
}
function command(fixture,args){
  // Fixed, isolated config and cwd; every caller below includes --local.
  if(!args.includes('--local')||args.includes('--remote'))throw new ProofFailure('Local fixture commands only.');
  const result=spawnSync(process.execPath,[wrangler,...args,'--config',fixture.file],{
    cwd:fixture.directory,encoding:'utf8',env,timeout:90_000,maxBuffer:4*1024*1024,
  });
  if(result.error||result.signal||result.status===null)throw new ProofFailure('The local D1 fixture process could not complete.');
  return result;
}
function run(fixture,args,label){
  const result=command(fixture,args);
  if(result.status!==0)throw new ProofFailure('Local D1 rehearsal failed: '+label);
  return result.stdout;
}
function denied(fixture,sql,expected){
  const result=command(fixture,['d1','execute','DB','--local','--command',sql]);
  if(result.status===0||!(result.stderr+result.stdout).includes(expected))throw new ProofFailure('Restored authorization constraint proof failed.');
}
const seedFor=hash=>`
INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt)
  VALUES('fixture-admin','Synthetic Admin','admin@example.invalid',1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
  ('fixture-member','Synthetic Member','member@example.invalid',1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt)
  VALUES('fixture-credential','fixture-admin','credential','fixture-admin','${hash.replaceAll("'","''")}',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
INSERT INTO app_first_administrator(singleton,user_id,granted_at) VALUES(1,'fixture-admin',1735689600000);
UPDATE "user" SET profile_revision=2,preferred_locale='uk',preferred_theme='dark' WHERE id='fixture-member';
INSERT INTO session(id,expiresAt,token,createdAt,updatedAt,userId)
  VALUES('fixture-session','2030-01-01T00:00:00Z','synthetic-session-placeholder',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,'fixture-member');
UPDATE app_account_access SET state='suspended',revision=revision+1,
  last_operation_id='fixture-suspension',last_actor_user_id='fixture-admin' WHERE user_id='fixture-member';
`;
const snapshotQuery=`SELECT
  (SELECT count(*) FROM "user") AS users,
  (SELECT count(*) FROM app_metadata WHERE id=1) AS metadata,
  (SELECT count(*) FROM account WHERE providerId='credential') AS credentials,
  (SELECT count(*) FROM app_access_audit) AS audit,
  (SELECT count(*) FROM session) AS sessions,
  (SELECT count(*) FROM d1_migrations) AS migrations,
  (SELECT role FROM app_account_access WHERE user_id='fixture-admin') AS adminRole,
  (SELECT state FROM app_account_access WHERE user_id='fixture-member') AS memberState,
  (SELECT revision FROM app_account_access WHERE user_id='fixture-member') AS memberRevision,
  (SELECT credential_revision FROM "user" WHERE id='fixture-member') AS credentialRevision,
  (SELECT profile_revision FROM "user" WHERE id='fixture-member') AS profileRevision,
  (SELECT preferred_locale FROM "user" WHERE id='fixture-member') AS locale,
  (SELECT preferred_theme FROM "user" WHERE id='fixture-member') AS theme,
  (SELECT count(*) FROM app_first_administrator) AS bootstrap,
  (SELECT count(*) FROM sqlite_schema WHERE type='trigger') AS triggers`;
function snapshot(fixture){
  const rows=JSON.parse(run(fixture,['d1','execute','DB','--local','--json','--command',snapshotQuery],'read verification'));
  const row=rows[0]?.results?.[0];
  if(!row||row.users!==2||row.metadata!==1||row.credentials!==1||row.audit!==2||row.sessions!==0||row.migrations!==migrationCount||
    row.adminRole!=='admin'||row.memberState!=='suspended'||row.memberRevision!==1||row.credentialRevision!==1||
    row.profileRevision!==2||row.locale!=='uk'||row.theme!=='dark'||row.bootstrap!==1||row.triggers<1){
    throw new ProofFailure('Synthetic D1 snapshot verification failed.');
  }
  return JSON.stringify(row);
}
async function credentialProof(fixture,password,expectedHash){
  const rows=JSON.parse(run(fixture,['d1','execute','DB','--local','--json','--command',"SELECT password FROM account WHERE id='fixture-credential'"],'read synthetic credential'));
  const hash=rows[0]?.results?.[0]?.password;
  if(hash!==expectedHash||!await verifyPassword({hash,password}))throw new ProofFailure('Synthetic credential restore verification failed.');
}
async function rehearse(){
  if(process.argv.length!==2)throw new ProofFailure('This rehearsal accepts no database, path or remote arguments.');
  const temp=mkdtempSync(join(tmpdir(),'full-saas-local-restore-'));
  try{
    const source=config(join(temp,'source'),'source'),target=config(join(temp,'target'),'target');
    const seedFile=join(temp,'seed.sql'),backup=join(temp,'backup.sql');
    const password=randomUUID()+randomUUID(),hash=await hashPassword(password);
    writeFileSync(seedFile,seedFor(hash),{flag:'wx',mode:0o600});
    run(source,['d1','migrations','apply','DB','--local'],'apply migrations');
    run(source,['d1','execute','DB','--local','--file',seedFile,'--yes'],'seed fixture');
    const before=snapshot(source);
    await credentialProof(source,password,hash);
    run(source,['d1','export','DB','--local','--output',backup,'--skip-confirmation'],'export');
    if(statSync(backup).size===0)throw new ProofFailure('Synthetic D1 export is empty.');
    chmodSync(backup,0o600);
    run(target,['d1','execute','DB','--local','--file',backup,'--yes'],'restore to empty separate database');
    await credentialProof(target,password,hash);
    if(snapshot(target)!==before)throw new ProofFailure('Restored snapshot differs from source.');
    denied(target,"UPDATE app_access_audit SET next_state='active' WHERE operation_id='fixture-suspension'",'access audit immutable');
    denied(target,"UPDATE app_account_access SET role='member',revision=revision+1,last_operation_id='fixture-self',last_actor_user_id='fixture-admin' WHERE user_id='fixture-admin'",'self access transition forbidden');
    if(snapshot(target)!==before||snapshot(source)!==before)throw new ProofFailure('Rehearsal changed a verified snapshot.');
    console.log('Synthetic local D1 export/restore verified: '+migrationCount+' migrations, synthetic credential, profile, roles, audit, revoked sessions and restored authorization constraints. No real data or remote calls.');
  }finally{rmSync(temp,{recursive:true,force:true})}
}
try{await rehearse()}catch(error){console.error(error instanceof ProofFailure?error.message:'Local D1 restore rehearsal failed. No real database was targeted.');process.exitCode=1}
