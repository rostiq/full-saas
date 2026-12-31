import { describe,expect,it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { bootstrapQuery } from '../scripts/local-admin-bootstrap-query.mjs';

describe('explicit local administrator setup',()=>{
  it('does not splice the requested email into SQL syntax',()=>{
    const email="fixture@example.invalid'OR'1'='1";
    const query=bootstrapQuery(email);
    expect(query).not.toContain(email);expect(query).toContain(Buffer.from(email.toLowerCase()).toString('hex'));
    expect(()=>bootstrapQuery('bad email')).toThrow();
    expect(()=>bootstrapQuery('test@example.invalid\n')).toThrow();
  });
  it('refuses remote and arbitrary extra command-line options before invoking Wrangler',()=>{
    for(const args of [[],['fixture@example.invalid','--remote'],['fixture@example.invalid','--env','production']]){
      const result=spawnSync(process.execPath,['scripts/local-admin-bootstrap.mjs',...args],{encoding:'utf8'});
      expect(result.status).toBe(1);expect(result.stderr).toContain('Usage:');
      expect(result.stdout).not.toContain('administrator granted');
    }
  });
});
