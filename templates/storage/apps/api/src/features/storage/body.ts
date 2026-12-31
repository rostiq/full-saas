import { storageMaxBytes,storageNameSchema } from '@full-saas/contracts';

type Upload={name:string;bytes:ArrayBuffer};
type BodyResult={ok:true;data:Upload}|{ok:false;status:number};
function nameFromHeader(value:string|null){
  if(!value||value.length>1024)return null;
  try{
    const parsed=storageNameSchema.safeParse(decodeURIComponent(value));
    return parsed.success?parsed.data:null;
  }catch{return null}
}
function lengthStatus(length:string|null){
  if(length===null)return null;
  if(!/^\d+$/u.test(length)||Number(length)===0)return 400;
  return Number(length)>storageMaxBytes?413:null;
}
function uploadHeaders(request:Request):{ok:true;name:string;length:string|null}|{ok:false;status:number}{
  const name=nameFromHeader(request.headers.get('X-Full-SaaS-Filename')),length=request.headers.get('Content-Length');
  if(!name||request.headers.get('Content-Type')!=='application/octet-stream'||request.headers.get('Content-Encoding')!==null)return {ok:false,status:400};
  const invalidLength=lengthStatus(length);
  return invalidLength!==null?{ok:false,status:invalidLength}:{ok:true,name,length};
}
function matchesLength(total:number,length:string|null){return total>0&&(length===null||total===Number(length))}
export async function readUpload(request:Request):Promise<BodyResult>{
  const headers=uploadHeaders(request);
  if(!headers.ok)return headers;
  const {name,length}=headers;
  if(!request.body||request.bodyUsed||request.body.locked)return {ok:false,status:400};
  const reader=request.body.getReader(),buffer=new Uint8Array(storageMaxBytes);
  let total=0,timeout:ReturnType<typeof setTimeout>|undefined;
  try{
    const deadline=new Promise<never>((_,reject)=>{timeout=setTimeout(()=>reject(Error('upload deadline')),5000)});
    while(true){
      const chunk=await Promise.race([reader.read(),deadline]);
      if(chunk.done)break;
      if(total+chunk.value.byteLength>storageMaxBytes){void reader.cancel().catch(()=>undefined);return {ok:false,status:413}}
      buffer.set(chunk.value,total);total+=chunk.value.byteLength;
    }
    if(!matchesLength(total,length))return {ok:false,status:400};
    return {ok:true,data:{name,bytes:buffer.slice(0,total).buffer}};
  }catch{void reader.cancel().catch(()=>undefined);return {ok:false,status:400}}
  finally{if(timeout)clearTimeout(timeout);reader.releaseLock()}
}
