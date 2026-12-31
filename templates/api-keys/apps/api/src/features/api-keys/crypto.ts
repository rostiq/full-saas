import { apiKeyTokenSchema } from '@full-saas/contracts';

export async function digestKey(token:string):Promise<string>{
  const buffer=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  return Array.from(new Uint8Array(buffer),byte=>byte.toString(16).padStart(2,'0')).join('');
}
export async function generateApiKey(){
  const random=crypto.getRandomValues(new Uint8Array(32));
  const token='fsak_'+btoa(String.fromCharCode(...random)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/u,'');
  return {token:apiKeyTokenSchema.parse(token),digest:await digestKey(token)};
}
export function parseBearer(header:string|null){
  const match=header?.match(/^Bearer (fsak_[A-Za-z0-9_-]{43})$/u);
  return match?.[1]??null;
}
