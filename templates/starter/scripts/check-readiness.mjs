import { pathToFileURL } from 'node:url';
import { parseHttpsOrigin } from './deployment-config.mjs';

const attempts=4;
const timeoutMs=10_000;
const retryDelayMs=2_000;
const responseLimit=8_192;
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function readReady(response){
  if(response.status!==200||!response.body||response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()!=='application/json'){
    await response.body?.cancel();
    return false;
  }
  const reader=response.body.getReader();
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let size=0,body='';
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>responseLimit){await reader.cancel();return false}
      body+=decoder.decode(value,{stream:true});
    }
    body+=decoder.decode();
    const value=JSON.parse(body);
    return value?.status==='ready'&&value.api==='up'&&value.database==='up';
  }finally{reader.releaseLock()}
}
export async function checkReadiness(origin,{fetcher=fetch,delay=sleep}={}){
  const endpoint=parseHttpsOrigin(origin)+'/api/health';
  for(let attempt=1;attempt<=attempts;attempt++){
    try{
      const response=await fetcher(endpoint,{method:'GET',redirect:'error',cache:'no-store',headers:{Accept:'application/json'},signal:AbortSignal.timeout(timeoutMs)});
      if(await readReady(response))return true;
    }catch{/* Network, timeout and invalid response are readiness failures. */}
    if(attempt<attempts)await delay(retryDelayMs);
  }
  return false;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(!await checkReadiness(process.env.READINESS_URL))throw Error('not ready');
    console.log('Readiness verified: API and database ready.');
  }catch{
    console.error('Readiness check failed. Review the configured HTTPS origin and service availability.');
    process.exitCode=1;
  }
}
