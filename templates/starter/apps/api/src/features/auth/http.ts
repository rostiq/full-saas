import { authBodyLimit,localAuthOrigin } from './config';

export function authReply(status:number,body:unknown,existing?:Headers){
  const headers=new Headers(existing);
  headers.set('Content-Type','application/json; charset=utf-8');
  headers.set('Cache-Control','no-store');headers.set('Referrer-Policy','no-referrer');headers.delete('Content-Length');
  return new Response(JSON.stringify(body),{status,headers});
}
export function authFailure(status:number){
  const errors:Record<number,string>={400:'INVALID_INPUT',401:'INVALID_CREDENTIALS',403:'FORBIDDEN',404:'NOT_FOUND',405:'METHOD_NOT_ALLOWED',409:'PROFILE_CONFLICT',413:'PAYLOAD_TOO_LARGE',429:'RATE_LIMITED',502:'AUTH_UNAVAILABLE',503:'AUTH_UNAVAILABLE'};
  return authReply(status,{error:{code:errors[status]??'AUTH_UNAVAILABLE',message:'Authentication request could not be completed'}});
}
export function trustedMutation(request:Request){
  const site=request.headers.get('Sec-Fetch-Site');
  return request.headers.get('Origin')===localAuthOrigin&&(site===null||site==='same-origin');
}
export function trustedRead(request:Request){
  const origin=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
  return (origin===null||origin===localAuthOrigin)&&(site===null||site==='same-origin');
}
function jsonHeaderStatus(request:Request,limit:number):number|null{
  if(request.headers.get('Content-Encoding')!==null||!/^application\/json(?:;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type')??''))return 400;
  const length=request.headers.get('Content-Length');
  if(length!==null&&!/^\d+$/.test(length))return 400;
  return length!==null&&Number(length)>limit?413:null;
}
function bodyReader(request:Request){
  return request.body&&!request.bodyUsed&&!request.body.locked?request.body.getReader():null;
}
export async function readJsonBytes(request:Request,limit=authBodyLimit):Promise<{ok:true;bytes:Uint8Array<ArrayBuffer>}|{ok:false;status:number}>{
  const invalidHeaders=jsonHeaderStatus(request,limit);
  if(invalidHeaders!==null)return {ok:false,status:invalidHeaders};
  const length=request.headers.get('Content-Length');
  const reader=bodyReader(request);
  if(!reader)return {ok:false,status:400};
  const bytes=new Uint8Array(limit);let total=0;
  let timeout:ReturnType<typeof setTimeout>|undefined;
  try{
    const deadline=new Promise<never>((_,reject)=>{timeout=setTimeout(()=>reject(Error('body deadline')),5000)});
    while(true){
      const chunk=await Promise.race([reader.read(),deadline]);
      if(chunk.done)break;
      if(total+chunk.value.byteLength>limit){void reader.cancel().catch(()=>undefined);return {ok:false,status:413}}
      bytes.set(chunk.value,total);total+=chunk.value.byteLength;
    }
    if(length!==null&&total!==Number(length))return {ok:false,status:400};
    return {ok:true,bytes:bytes.slice(0,total)};
  }catch{void reader.cancel().catch(()=>undefined);return {ok:false,status:400}}
  finally{if(timeout)clearTimeout(timeout);reader.releaseLock()}
}
export async function readAuthJson(request:Request):Promise<{ok:true;body:unknown}|{ok:false;status:number}>{
  const result=await readJsonBytes(request);
  if(!result.ok)return result;
  try{return {ok:true,body:JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(result.bytes))}}catch{return {ok:false,status:400}}
}
export function providerRequest(request:Request,body?:unknown){
  const url=new URL(request.url);
  const target=new URL(url.pathname,localAuthOrigin);
  if(url.pathname==='/api/auth/verify-email'){
    const token=url.searchParams.get('token');
    if(token)target.searchParams.set('token',token);
    target.searchParams.set('callbackURL','/');
  }
  const headers=new Headers();
  for(const name of ['Cookie','Origin','Sec-Fetch-Site','Sec-Fetch-Mode','Sec-Fetch-Dest','User-Agent']){
    const value=request.headers.get(name);if(value!==null)headers.set(name,value);
  }
  // Local server only; do not trust a submitted proxy/IP header for rate limiting.
  headers.set('x-full-saas-local-peer','127.0.0.1');
  if(body!==undefined)headers.set('Content-Type','application/json');
  return new Request(target,{method:request.method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})});
}
