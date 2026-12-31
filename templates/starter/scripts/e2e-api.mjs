import { spawn,spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join,dirname,resolve } from 'node:path';

const directory=process.env.FULL_SAAS_E2E_DIR;
if(!directory)throw Error('Run npm run test:e2e for isolated browser tests.');
const require=createRequire(new URL('../apps/api/package.json',import.meta.url));
const wrangler=resolve(dirname(require.resolve('wrangler/package.json')),'bin/wrangler.js');
const flags=['--config',join(directory,'wrangler.json'),'--local','--persist-to',join(directory,'state')];
const migrate=spawnSync(process.execPath,[wrangler,'d1','migrations','apply','DB',...flags],{stdio:'inherit'});
if(migrate.error||migrate.status!==0)process.exit(1);
const server=spawn(process.execPath,[wrangler,'dev',...flags,'--ip','127.0.0.1','--port','8787'],{stdio:'inherit'});
let stopping=false;
function stop(){if(!stopping){stopping=true;server.kill('SIGTERM')}}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
server.on('exit',code=>{process.exitCode=stopping?0:code??1});
server.on('error',()=>{process.exitCode=1});
