import { mkdtempSync,writeFileSync,rmSync,readFileSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { randomBytes,randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const root=fileURLToPath(new URL('..',import.meta.url));
const require=createRequire(import.meta.url);
const projects=['desktop','mobile'];
function selectedProjects(args){
  const selected=[],remaining=[];
  for(let i=0;i<args.length;i++){
    const arg=args[i];
    if(arg==='--project')selected.push(args[++i]);
    else if(arg.startsWith('--project='))selected.push(arg.slice('--project='.length));
    else if(arg==='-c'||arg==='--config'||arg.startsWith('--config='))throw Error('The isolated browser runner uses its own approved config.');
    else remaining.push(arg);
  }
  if(selected.some(project=>!projects.includes(project)))throw Error('Choose desktop or mobile.');
  return {projects:selected.length?[...new Set(selected)]:projects,args:remaining};
}
function runProject(project,args){
  const directory=mkdtempSync(join(tmpdir(),'full-saas-e2e-'));
  try{
  const source=JSON.parse(readFileSync(join(root,'apps/api/wrangler.jsonc'),'utf8'));
  // Explicit throwaway config outside the developer's project; only root
  // Worker source/assets/compatibility and a new, local D1 ID participate.
  const config={name:'full-saas-e2e',main:resolve(root,'apps/api',source.main),compatibility_date:source.compatibility_date,
    assets:{...source.assets,directory:resolve(root,'apps/api',source.assets.directory)},
    d1_databases:[{binding:'DB',database_name:'full-saas-e2e-db',database_id:randomUUID(),migrations_dir:resolve(root,'apps/api/migrations')}],
    vars:{FULL_SAAS_AUTH_MODE:'local',BETTER_AUTH_SECRET:randomBytes(32).toString('base64url')}};
  writeFileSync(join(directory,'wrangler.json'),JSON.stringify(config),{mode:0o600,flag:'wx'});
  const result=spawnSync(process.execPath,[require.resolve('@playwright/test/cli'),'test','--project='+project,...args],{
    cwd:root,stdio:'inherit',env:{...process.env,FULL_SAAS_E2E_DIR:directory,WRANGLER_SEND_METRICS:'false'},
  });
  return result.status??1;
  }finally{rmSync(directory,{recursive:true,force:true})}
}
try{
  const selection=selectedProjects(process.argv.slice(2));
  // Different browser projects intentionally use different disposable D1
  // instances so their synthetic local-peer identities do not share auth limits.
  let failed=false;
  for(const project of selection.projects)if(runProject(project,selection.args)!==0)failed=true;
  process.exitCode=failed?1:0;
}catch(error){console.error(error instanceof Error?error.message:'Isolated browser test setup failed.');process.exitCode=1}
