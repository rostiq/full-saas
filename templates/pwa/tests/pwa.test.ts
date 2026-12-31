import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe,expect,it,vi } from 'vitest';
const source=readFileSync(new URL('../apps/web/public/pwa-sw.js',import.meta.url),'utf8');
type NavRequest={method:string;mode:string;url:string};
type FetchEventFixture={request:NavRequest;respondWith:(response:Promise<Response>)=>void};
function worker(fetcher:(request:NavRequest,init?:RequestInit)=>Promise<Response>){
  let handler:(event:FetchEventFixture)=>void=()=>{throw Error('Missing worker fetch event')};
  runInNewContext(source,{self:{location:{origin:'https://preview.example.invalid'},
    addEventListener:(type:string,callback:typeof handler)=>{if(type==='fetch')handler=callback}},
    fetch:fetcher,Response,URL});
  return (request:NavRequest)=>{
    let response:Promise<Response>|undefined;
    handler({request,respondWith:value=>{response=value}});
    return response;
  };
}
const nav=(path:string,method='GET',mode='navigate'):NavRequest=>({method,mode,url:'https://preview.example.invalid'+path});
describe('PWA worker privacy and network-first boundaries',()=>{
  it('passes through the real network response unchanged, including authorization and server errors',async()=>{
    for(const code of [200,401,403,503]){
      const response=new Response('synthetic live response',{status:code});
      const fetcher=vi.fn(async()=>response);
      expect(await worker(fetcher)(nav('/app/profile'))).toBe(response);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(fetcher).toHaveBeenCalledWith(nav('/app/profile'),{cache:'no-store'});
    }
  });
  it('returns only generic offline HTML with no-store instead of stale account data',async()=>{
    const fetcher=vi.fn(async()=>{throw Error('synthetic private network detail')});
    for(const path of ['/','/login','/app/admin?token=synthetic-secret']){
      const result=await worker(fetcher)(nav(path));
      expect(result?.status).toBe(503);
      expect(result?.headers.get('cache-control')).toBe('no-store');
      const body=await result?.text();
      expect(body).toContain('You are offline');
      expect(body).not.toMatch(/synthetic-secret|private network detail/);
    }
  });
  it('does not intercept API, mutations, resources, unknown routes or other origins',()=>{
    const fetcher=vi.fn(async()=>new Response('not called'));
    const handle=worker(fetcher);
    for(const request of [nav('/api/health'),nav('/api/app/admin/access','POST'),nav('/app','POST'),
      nav('/app','GET','cors'),nav('/assets/app.js','GET','no-cors'),nav('/unknown'),{...nav('/'),url:'https://other.example.invalid/'}]){
      expect(handle(request)).toBeUndefined();
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
});
