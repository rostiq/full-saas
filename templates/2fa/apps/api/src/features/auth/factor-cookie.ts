import { providerRequest } from './http';

const challengeName='better-auth.two_factor';
const sessionName='better-auth.session_token';
function cookieValues(header:string,name:string){
  return header.split(';').map(part=>part.trim()).filter(part=>part.startsWith(name+'='));
}
export function requestChallenge(request:Request){
  const values=cookieValues(request.headers.get('Cookie')??'',challengeName);
  return values.length===1&&values[0]!.length<=512?values[0]!:null;
}
function safeCookie(cookie:string){
  return /;\s*HttpOnly(?:;|$)/i.test(cookie)&&/;\s*SameSite=Lax(?:;|$)/i.test(cookie)&&/;\s*Path=\/(?:;|$)/i.test(cookie)&&!/;\s*Domain=/i.test(cookie);
}
export function responseChallenge(response:Response){
  const cookies=response.headers.getSetCookie().filter(cookie=>cookie.startsWith(challengeName+'=')&&!/Max-Age=0(?:;|$)/i.test(cookie));
  if(cookies.length!==1||cookies[0]!.length>1024||!safeCookie(cookies[0]!))return null;
  return {value:cookies[0]!.split(';')[0]!,header:cookies[0]!};
}
export async function challengeDigest(cookie:string){
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(cookie)));
  return Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
}
export function scopedProviderRequest(request:Request,path:string,body:unknown,cookie?:string){
  const headers=new Headers(request.headers);headers.delete('Cookie');
  if(cookie)headers.set('Cookie',cookie);
  const target=new Request(new URL('/api/auth/'+path,request.url),{method:'POST',headers});
  return providerRequest(target,body);
}
export function requestSessionCookie(request:Request){
  const values=cookieValues(request.headers.get('Cookie')??'',sessionName);
  return values.length===1&&values[0]!.length<=1024?values[0]!:null;
}
export function verifiedCookieHeaders(response:Response,clearChallenge=false){
  const cookies=response.headers.getSetCookie().filter(cookie=>cookie.startsWith(sessionName+'=')&&safeCookie(cookie));
  const headers=new Headers();
  for(const cookie of cookies)headers.append('Set-Cookie',cookie);
  if(clearChallenge)headers.append('Set-Cookie',challengeName+'=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  return headers;
}

export function primaryChallengeHeaders(header:string){
  const headers=new Headers({'Set-Cookie':header});
  headers.append('Set-Cookie',sessionName+'=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  return headers;
}
