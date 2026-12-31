import { billingLimits } from './config';

function parseSignature(header:string|null,now:number){
  if(!header||header.length>1024)return null;
  const pairs=header.split(',').map(part=>part.trim());
  const times=pairs.filter(part=>part.startsWith('t=')).map(part=>part.slice(2));
  const signatures=pairs.filter(part=>part.startsWith('v1=')).map(part=>part.slice(3));
  if(times.length!==1||!/^[0-9]{1,12}$/u.test(times[0]!)||signatures.length===0||signatures.length>5)return null;
  if(Math.abs(Number(times[0])-now)>billingLimits.signatureSeconds||signatures.some(value=>! /^[a-f0-9]{64}$/u.test(value)))return null;
  return {time:times[0]!,signatures};
}
export async function signedStripeBody(secret:string,header:string|null,body:Uint8Array<ArrayBuffer>,now:number){
  const parsed=parseSignature(header,now);if(!parsed)return false;
  const encoder=new TextEncoder(),prefix=encoder.encode(parsed.time+'.'),signed=new Uint8Array(prefix.length+body.length);
  signed.set(prefix);signed.set(body,prefix.length);
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  const results=await Promise.all(parsed.signatures.map(value=>{
    const bytes=Uint8Array.from(value.match(/../gu)!,part=>Number.parseInt(part,16));
    return crypto.subtle.verify('HMAC',key,bytes,signed);
  }));
  return results.some(Boolean);
}
export async function eventDigest(body:Uint8Array<ArrayBuffer>){
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',body));
  return Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
}
