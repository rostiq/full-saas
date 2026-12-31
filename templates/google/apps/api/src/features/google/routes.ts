import { z } from 'zod';
import { googleStartSchema,googleStatusSchema } from '@full-saas/contracts';
import { localAuthConfig,localAuthOrigin,type AuthBindings } from '../auth/config';
import { createLocalAuthProvider } from '../auth/provider';
import { authFailure,authReply,providerRequest,readAuthJson,trustedMutation,trustedRead } from '../auth/http';
import { googleAuthorizationURL,googleConfig,type GoogleConfig } from './config';

const callbackPath='/api/auth/callback/google';
const successPath='/app',failurePath='/?auth=google_failed';
const emptySchema=z.object({}).strict();
const providerStartSchema=googleStartSchema.extend({redirect:z.literal(false)}).strict();
type Enabled={local:NonNullable<ReturnType<typeof localAuthConfig>>;google:GoogleConfig};
function enabled(request:Request,env:AuthBindings|undefined):Enabled|null{
  const local=localAuthConfig(env,request),google=googleConfig(env);
  return local&&google?{local,google}:null;
}
export function googleStatusRoute(request:Request,env:AuthBindings|undefined){
  if(request.method!=='GET')return authFailure(405);
  if(new URL(request.url).search||!trustedRead(request))return authFailure(403);
  return authReply(200,googleStatusSchema.parse({enabled:!!enabled(request,env)}));
}
function authorizationQuery(query:URLSearchParams,config:GoogleConfig){
  return query.get('client_id')===config.clientId&&query.get('redirect_uri')===localAuthOrigin+callbackPath
    &&query.get('response_type')==='code'&&query.get('code_challenge_method')==='S256'
    &&!!query.get('code_challenge')&&!!query.get('state')&&!!query.get('nonce');
}
function redirectURL(value:string,config:GoogleConfig){
  try{
    const target=new URL(value),expected=new URL(googleAuthorizationURL),query=target.searchParams;
    if(target.origin!==expected.origin||target.pathname!==expected.pathname||target.username||target.password||target.hash)return null;
    return authorizationQuery(query,config)?target.href:null;
  }catch{return null}
}
function redirectHeaders(location:string,response?:Response){
  const headers=new Headers({Location:location,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
  for(const cookie of response?.headers.getSetCookie()??[])headers.append('Set-Cookie',cookie);
  return new Response(null,{status:303,headers});
}
async function startProvider(request:Request,options:Enabled){
  const body=await readAuthJson(request);
  if(!body.ok||!emptySchema.safeParse(body.body).success)return authFailure(400);
  const auth=createLocalAuthProvider({...options.local,google:options.google});
  const target=new Request(localAuthOrigin+'/api/auth/sign-in/social',{method:'POST',headers:providerRequest(request,{}).headers,
    body:JSON.stringify({provider:'google',callbackURL:localAuthOrigin+successPath,errorCallbackURL:localAuthOrigin+failurePath,newUserCallbackURL:localAuthOrigin+successPath,disableRedirect:true,requestSignUp:true})});
  const response=await auth.handler(target);
  if(!response.ok)return authFailure(response.status===429?429:503);
  const parsed=providerStartSchema.safeParse(await response.json());
  const url=parsed.success?redirectURL(parsed.data.url,options.google):null;
  if(!url)return authFailure(503);
  const headers=new Headers();
  for(const cookie of response.headers.getSetCookie())headers.append('Set-Cookie',cookie);
  return authReply(200,{url},headers);
}
export async function googleStartRoute(request:Request,env:AuthBindings|undefined){
  const options=enabled(request,env);
  if(!options)return authFailure(404);
  if(request.method!=='POST')return authFailure(405);
  if(new URL(request.url).search||!trustedMutation(request))return authFailure(403);
  try{return await startProvider(request,options)}catch{return authFailure(503)}
}
const callbackFields=new Set(['code','state','error','error_description','iss','scope','authuser','prompt','hd']);
function callbackQuery(request:Request){
  const source=new URL(request.url);
  const target=new URL(callbackPath,localAuthOrigin);
  if(source.search.length>4096)return null;
  for(const [key,value] of source.searchParams){
    if(!callbackFields.has(key)||source.searchParams.getAll(key).length!==1||value.length>2048)return null;
    if(key==='code'||key==='state'||key==='error'||key==='iss')target.searchParams.set(key,value);
  }
  return target.searchParams.get('state')?target:null;
}
export async function googleCallbackRoute(request:Request,env:AuthBindings|undefined){
  const options=enabled(request,env);
  if(!options)return authFailure(404);
  if(request.method!=='GET')return authFailure(405);
  const url=callbackQuery(request);
  if(!url)return redirectHeaders(failurePath);
  try{
    const auth=createLocalAuthProvider({...options.local,google:options.google});
    const response=await auth.handler(new Request(url,{headers:providerRequest(request).headers}));
    const location=response.headers.get('Location');
    if(response.status<300||response.status>=400||!location)return redirectHeaders(failurePath);
    const target=new URL(location,localAuthOrigin);
    if(target.origin!==localAuthOrigin||target.pathname!==successPath||target.search||target.hash)return redirectHeaders(failurePath);
    return redirectHeaders(successPath,response);
  }catch{return redirectHeaders(failurePath)}
}
