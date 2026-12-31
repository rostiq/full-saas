import { describe,expect,it } from 'vitest';
import { copyFileSync,mkdtempSync,mkdirSync,readFileSync,statSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

describe('local auth configuration',()=>{
  it('creates a private random secret once and preserves existing configuration',()=>{
    const dir=mkdtempSync(join(tmpdir(),'local-auth-init-'));
    try{
      mkdirSync(join(dir,'scripts'));mkdirSync(join(dir,'apps','api'),{recursive:true});
      const script=join(dir,'scripts','local-auth-init.mjs');
      copyFileSync('scripts/local-auth-init.mjs',script);
      const run=()=>spawnSync(process.execPath,[script],{encoding:'utf8'});
      const first=run();expect(first.status).toBe(0);
      const file=join(dir,'apps','api','.dev.vars');
      const contents=readFileSync(file,'utf8');
      expect(contents).toMatch(/^FULL_SAAS_AUTH_MODE=local\nBETTER_AUTH_SECRET=[A-Za-z0-9_-]{43}\n$/);
      if(process.platform!=='win32')expect(statSync(file).mode&0o077).toBe(0);
      expect(first.stdout).not.toContain(contents.split('BETTER_AUTH_SECRET=')[1]?.trim());
      expect(run().status).toBe(0);expect(readFileSync(file,'utf8')).toBe(contents);
    }finally{rmSync(dir,{recursive:true,force:true})}
  });
});
