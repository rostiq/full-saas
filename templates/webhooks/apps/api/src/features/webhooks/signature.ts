import { webhookClockSkewMs } from '@full-saas/contracts';

const secretPattern=/^[A-Za-z0-9_-]{43}$/u;
const timestampPattern=/^[1-9][0-9]{12}$/u;
const signaturePattern=/^v1=([0-9a-f]{64})$/u;
export function webhookSecret(secret:string|undefined,authSecret:string|undefined){
  return secret&&secret!==authSecret&&secretPattern.test(secret)?secret:null;
}
export function signedHeaders(request:Request,now:number){
  const timestamp=request.headers.get('X-FullSaaS-Timestamp')??'';
  const digest=signaturePattern.exec(request.headers.get('X-FullSaaS-Signature')??'')?.[1];
  if(!timestampPattern.test(timestamp)||!digest||Math.abs(now-Number(timestamp))>webhookClockSkewMs)return null;
  return {timestamp,digest};
}
const encoder=new TextEncoder();
export function signatureBytes(timestamp:string,body:Uint8Array<ArrayBuffer>){
  const prefix=encoder.encode(timestamp+'.');
  const payload=new Uint8Array(prefix.length+body.length);
  payload.set(prefix);payload.set(body,prefix.length);return payload;
}
function fromHex(hex:string){
  return Uint8Array.from(hex.match(/.{2}/gu)??[],value=>Number.parseInt(value,16));
}
export async function verifySignature(secret:string,timestamp:string,hex:string,body:Uint8Array<ArrayBuffer>){
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  return crypto.subtle.verify('HMAC',key,fromHex(hex),signatureBytes(timestamp,body));
}
export async function webhookDigest(body:Uint8Array<ArrayBuffer>){
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',body))].map(byte=>byte.toString(16).padStart(2,'0')).join('');
}
