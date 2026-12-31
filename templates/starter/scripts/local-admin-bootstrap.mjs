import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname,resolve } from 'node:path';
import { bootstrapQuery } from './local-admin-bootstrap-query.mjs';

function main(){
  if(process.argv.length!==3)throw Error('Usage: npm run auth:bootstrap-admin -- <verified-local-email>');
  const sql=bootstrapQuery(process.argv[2]);
  const cwd=fileURLToPath(new URL('../apps/api',import.meta.url));
  const require=createRequire(new URL('../apps/api/package.json',import.meta.url));
  const packagePath=require.resolve('wrangler/package.json');
  const wrangler=resolve(dirname(packagePath),'bin/wrangler.js');
  // No caller-controlled flags, environment target, shell, remote database, or credentials.
  const result=spawnSync(process.execPath,[wrangler,'d1','execute','DB','--local','--json','--command',sql],{cwd,encoding:'utf8',timeout:30_000});
  if(result.error||result.status!==0)throw Error('Local grant failed. Apply local migrations and inspect the local database.');
  const data=JSON.parse(result.stdout);
  if(!Array.isArray(data)||data.length!==1||!data[0].success||data[0].results?.length!==1||data[0].results[0]?.singleton!==1)
    throw Error('No grant created: the selected credential is not verified, or an initial administrator already exists.');
  console.log('Initial administrator granted to the explicitly selected verified local account.');
}
try{main()}catch(error){console.error(error instanceof Error?error.message:'Local grant failed');process.exitCode=1}
