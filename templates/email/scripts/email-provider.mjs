import { createHash } from 'node:crypto';
import { limits,validMailId,validEmail,validKey } from './email-config.mjs';

const endpoint='https://api.resend.com/emails';
const origin='http://127.0.0.1:5173';
function verificationLink(url){
  const token=url.searchParams.getAll('token'),callback=url.searchParams.getAll('callbackURL');
  return url.pathname==='/api/auth/verify-email'&&!url.hash&&token.length===1&&/^[A-Za-z0-9._-]{20,2048}$/u.test(token[0])
    &&callback.length<=1&&(callback.length===0||callback[0]==='/'||callback[0]===origin+'/')&&[...url.searchParams.keys()].every(key=>key==='token'||key==='callbackURL');
}
function recoveryLink(url){
  const params=new URLSearchParams(url.hash.slice(1)),tokens=params.getAll('reset');
  return url.pathname==='/'&&!url.search&&tokens.length===1&&/^[A-Za-z0-9]{24}$/u.test(tokens[0])&&[...params.keys()].every(key=>key==='reset');
}
export function mailPayload(mail,config){
  if(!mail||!validMailId(mail.id)||mail.recipient!==config.recipient||typeof mail.url!=='string'||mail.url.length>4096)return null;
  if(!validEmail(config.recipient)||!validEmail(config.from))return null;
  let url;try{url=new URL(mail.url)}catch{return null}
  if(url.origin!==origin||url.username||url.password)return null;
  const verifying=mail.purpose==='verify_email';
  if(verifying?!verificationLink(url):mail.purpose!=='reset_password'||!recoveryLink(url))return null;
  const subject=verifying?'Confirm your FullSaaS local email':'Reset your FullSaaS local password';
  const text=(verifying?'Confirm your email in your local development app:':'Open your local development app to set a new password:')+'\n\n'+mail.url+'\n\nThis short-lived link works only on the machine running the local app. If you did not request it, ignore this email.';
  return {from:config.from,to:[config.recipient],subject,text};
}
export const payloadDigest=payload=>createHash('sha256').update(JSON.stringify(payload)).digest('hex');
async function boundedJson(response){
  const length=response.headers.get('content-length');
  if(length!==null&&(!/^\d+$/u.test(length)||Number(length)>limits.responseBytes)){await response.body?.cancel().catch(()=>{});return null}
  const reader=response.body?.getReader();if(!reader)return null;
  const bytes=new Uint8Array(limits.responseBytes);let offset=0;
  try{
    while(true){
      const {value,done}=await reader.read();if(done)break;
      if(offset+value.length>bytes.length){await reader.cancel();return null}
      bytes.set(value,offset);offset+=value.length;
    }
    try{return JSON.parse(new TextDecoder().decode(bytes.subarray(0,offset)))}catch{return null}
  }finally{reader.releaseLock()}
}
const retryable=()=>({state:'retryable',providerId:null});
const rejected=()=>({state:'rejected',providerId:null});
function validPayload(payload,config){
  return payload&&payload.from===config.from&&Array.isArray(payload.to)&&payload.to.length===1&&payload.to[0]===config.recipient
    &&typeof payload.subject==='string'&&payload.subject.length<=128&&typeof payload.text==='string'&&payload.text.length<=8192;
}
export async function sendMail(payload,config,id,transport=fetch){
  if(!validMailId(id)||!validKey(config.key)||!validEmail(config.from)||!validEmail(config.recipient)||!validPayload(payload,config))return rejected();
  try{
    const response=await transport(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(limits.timeoutMs),
      headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/json','Idempotency-Key':'full-saas-auth-mail/'+id},
      body:JSON.stringify(payload)});
    if(!response.ok){
      await response.body?.cancel().catch(()=>{});
      return response.status===409||response.status===429||response.status>=500?retryable():rejected();
    }
    const data=await boundedJson(response);
    return data&&typeof data.id==='string'&&/^[A-Za-z0-9_-]{1,128}$/u.test(data.id)?{state:'accepted',providerId:data.id}:retryable();
  }catch{return retryable()}
}
