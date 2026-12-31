import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const cwd=fileURLToPath(new URL('../apps/api',import.meta.url));
const result=spawnSync(process.platform==='win32'?'npm.cmd':'npm',[
  'exec','--','wrangler','d1','execute','DB','--local','--json',
  '--command','SELECT recipient,purpose,url,expires_at FROM auth_local_mail WHERE expires_at>unixepoch()*1000 ORDER BY created_at DESC LIMIT 10',
],{cwd,stdio:'inherit',shell:process.platform==='win32'});
if(result.error||result.status!==0)process.exitCode=1;
