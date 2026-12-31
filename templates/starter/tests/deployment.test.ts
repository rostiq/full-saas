import { readFileSync } from 'node:fs';
import { describe,expect,it,vi } from 'vitest';
import { parseHttpsOrigin,validateStageConfig } from '../scripts/deployment-config.mjs';
import { checkReadiness } from '../scripts/check-readiness.mjs';

const project=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).name;
const stage='https://stage.example.invalid',prod='https://app.example.invalid';
const fixture=()=>{
  const config=JSON.parse(readFileSync(new URL('../apps/api/wrangler.jsonc',import.meta.url),'utf8'));
  config.env.staging.d1_databases[0].database_id='12345678-1234-4321-8123-123456789abc';
  return config;
};
describe('isolated deployment configuration',()=>{
  it('accepts the generated config only with its own non-placeholder staging ID',()=>{
    expect(validateStageConfig(fixture(),project,stage+'/',prod)).toBe(stage);
    const pristine=JSON.parse(readFileSync(new URL('../apps/api/wrangler.jsonc',import.meta.url),'utf8'));
    expect(()=>validateStageConfig(pristine,project,stage,prod)).toThrow();
  });
  it('rejects wrong names, duplicate or malformed IDs, wrong bindings and migration paths',()=>{
    const cases=[
      (c:ReturnType<typeof fixture>)=>{c.env.staging.name=c.env.production.name},
      (c:ReturnType<typeof fixture>)=>{c.env.production.d1_databases[0].database_id=c.env.staging.d1_databases[0].database_id.toUpperCase()},
      (c:ReturnType<typeof fixture>)=>{c.env.staging.d1_databases[0].database_id='not-a-uuid'},
      (c:ReturnType<typeof fixture>)=>{c.env.staging.d1_databases[0].database_name=project+'-production'},
      (c:ReturnType<typeof fixture>)=>{c.env.staging.d1_databases[0].binding='OTHER'},
      (c:ReturnType<typeof fixture>)=>{c.env.staging.d1_databases[0].migrations_dir='../production'},
      (c:ReturnType<typeof fixture>)=>{c.env.staging.d1_databases.push(c.d1_databases[0])},
      (c:ReturnType<typeof fixture>)=>{c.env.staging.d1_databases[0].preview_database_id=c.d1_databases[0].database_id},
    ];
    for(const mutate of cases){const config=fixture();mutate(config);expect(()=>validateStageConfig(config,project,stage,prod)).toThrow()}
  });
  it('rejects non-HTTPS, non-origin and credential-bearing inputs or identical stage and prod origins',()=>{
    expect(()=>validateStageConfig(fixture(),project,prod+'/',prod)).toThrow();
    for(const value of ['', 'http://stage.example.invalid','https://u:p@stage.example.invalid','https://stage.example.invalid/path','https://stage.example.invalid/?key=synthetic','https://stage.example.invalid/#fragment',' https://stage.example.invalid','https://stage.example.invalid/x/../']){
      expect(()=>parseHttpsOrigin(value)).toThrow();
    }
  });
});
const ready={status:'ready',api:'up',database:'up'};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json'}});
describe('bounded readiness check',()=>{
  it('polls only the fixed path and requires all readiness fields',async()=>{
    const fetcher=vi.fn().mockResolvedValueOnce(json({status:'ready',api:'up',database:'down'}))
      .mockResolvedValueOnce(json(ready));
    const delay=vi.fn(async()=>undefined);
    expect(await checkReadiness(stage,{fetcher,delay})).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher).toHaveBeenCalledWith(stage+'/api/health',expect.objectContaining({method:'GET',redirect:'error',cache:'no-store',signal:expect.any(AbortSignal)}));
    expect(delay).toHaveBeenCalledTimes(1);
  });
  it('fails closed after four attempts on non-200, malformed, oversized or wrong media type',async()=>{
    const fetcher=vi.fn().mockResolvedValueOnce(json(ready,503))
      .mockResolvedValueOnce(new Response('{bad',{headers:{'content-type':'application/json'}}))
      .mockResolvedValueOnce(new Response('x'.repeat(8193),{headers:{'content-type':'application/json'}}))
      .mockResolvedValueOnce(new Response(JSON.stringify(ready),{headers:{'content-type':'text/html'}}));
    const delay=vi.fn(async()=>undefined);
    expect(await checkReadiness(stage,{fetcher,delay})).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(4);
    expect(delay).toHaveBeenCalledTimes(3);
  });
  it('fails without following redirects and rejects invalid origins before any fetch',async()=>{
    const fetcher=vi.fn().mockRejectedValue(Error('synthetic network/redirect error'));
    const delay=vi.fn(async()=>undefined);
    expect(await checkReadiness(stage,{fetcher,delay})).toBe(false);
    expect(fetcher).toHaveBeenCalledTimes(4);
    fetcher.mockClear();
    await expect(checkReadiness('https://stage.example.invalid?private=synthetic',{fetcher,delay})).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });
});
