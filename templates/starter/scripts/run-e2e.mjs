import { mkdtempSync,writeFileSync,rmSync,readFileSync } from 'node:fs';
import { join,resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { randomBytes,randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const root=fileURLToPath(new URL('..',import.meta.url));
const require=createRequire(import.meta.url);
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
  const result=spawnSync(process.execPath,[require.resolve('@playwright/test/cli'),'test',...process.argv.slice(2)],{
    cwd:root,stdio:'inherit',env:{...process.env,FULL_SAAS_E2E_DIR:directory,WRANGLER_SEND_METRICS:'false'},
  });
  process.exitCode=result.status??1;
}catch{console.error('Isolated browser test setup failed.');process.exitCode=1}
finally{rmSync(directory,{recursive:true,force:true})}
