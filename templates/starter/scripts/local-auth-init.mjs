import { randomBytes } from 'node:crypto';
import { writeFileSync, lstatSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const path=fileURLToPath(new URL('../apps/api/.dev.vars',import.meta.url));
try {
  const existing=lstatSync(path);
  if(!existing.isFile()||existing.isSymbolicLink())throw Error('Expected a regular local .dev.vars file');
  console.log('Existing local auth configuration preserved.');
} catch(error) {
  if(error.code!=='ENOENT')throw error;
  const contents='FULL_SAAS_AUTH_MODE=local\nBETTER_AUTH_SECRET='+randomBytes(32).toString('base64url')+'\n';
  writeFileSync(path,contents,{mode:0o600,flag:'wx'});
  console.log('Created private local auth configuration.');
}
