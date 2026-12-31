export async function digestOpaqueSecret(token:string):Promise<string>{
  const buffer=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  return Array.from(new Uint8Array(buffer),byte=>byte.toString(16).padStart(2,'0')).join('');
}
export async function generateOpaqueSecret(prefix:string){
  const random=crypto.getRandomValues(new Uint8Array(32));
  const token=prefix+btoa(String.fromCharCode(...random)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/u,'');
  return {token,digest:await digestOpaqueSecret(token)};
}
