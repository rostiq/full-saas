import { z } from 'zod';
import { credentialSchema,signupSchema,authIdentitySchema,type Credential } from '@full-saas/contracts';
import { localAuthConfig,localAuthOrigin,type AuthBindings } from './config';
import { createLocalAuthProvider,type LocalAuthProvider } from './provider';
import { authFailure,authReply,providerRequest,readAuthJson,trustedMutation } from './http';


const loginResult=z.object({token:z.string().min(1).max(512),user:authIdentitySchema});
const accountRevision=z.object({id:z.string().min(1).max(128),credential_revision:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)});

async function revision(db:D1Database,email:string){
  const row=await db.prepare('SELECT id,credential_revision FROM "user" WHERE email=?').bind(email).first();
  return accountRevision.safeParse(row);
}
function providerFailure(response:Response){
  if(response.status===429){
    const headers=new Headers();const retry=response.headers.get('Retry-After');
    if(retry)headers.set('Retry-After',retry);
    return authReply(429,{error:{code:'RATE_LIMITED',message:'Retry later'}},headers);
  }
  return authFailure(response.status>=500?503:401);
}
async function login(auth:LocalAuthProvider,db:D1Database,request:Request,credential:Credential){
  const before=await revision(db,credential.email);
  const response=await auth.handler(providerRequest(request,credential));
  if(!response.ok)return providerFailure(response);
  const data=loginResult.safeParse(await response.json());
  if(!data.success)return authFailure(503);
  const after=await revision(db,credential.email);
  if(!before.success||!after.success||before.data.id!==data.data.user.id||after.data.id!==before.data.id||after.data.credential_revision!==before.data.credential_revision){
    await db.prepare('DELETE FROM session WHERE token=? AND userId=?').bind(data.data.token,data.data.user.id).run();
    return authFailure(401);
  }
  // Never return the provider bearer in JSON. Only the HttpOnly cookie transports it.
  return authReply(200,{user:data.data.user},response.headers);
}
async function session(auth:LocalAuthProvider,request:Request){
  const data=await auth.api.getSession({headers:providerRequest(request).headers});
  if(!data)return authFailure(401);
  const identity=authIdentitySchema.safeParse(data.user);
  return identity.success?authReply(200,{user:identity.data}):authFailure(401);
}
async function signup(auth:LocalAuthProvider,request:Request){
  const data=await readAuthJson(request);
  if(!data.ok)return authFailure(data.status);
  const parsed=signupSchema.safeParse(data.body);
  if(!parsed.success)return authFailure(400);
  const response=await auth.handler(providerRequest(request,{...parsed.data,callbackURL:'/'}));
  return response.ok?authReply(202,{accepted:true}):providerFailure(response);
}
async function signIn(auth:LocalAuthProvider,db:D1Database,request:Request){
  const data=await readAuthJson(request);
  if(!data.ok)return authFailure(data.status);
  const parsed=credentialSchema.safeParse(data.body);
  return parsed.success?login(auth,db,request,parsed.data):authFailure(400);
}
async function signOut(auth:LocalAuthProvider,request:Request){
  const response=await auth.handler(providerRequest(request,{}));
  return response.ok?authReply(200,{signedOut:true},response.headers):providerFailure(response);
}

async function verifyEmail(auth:LocalAuthProvider,request:Request){
  const query=new URL(request.url).searchParams;
  const tokens=query.getAll('token');
  if(tokens.length!==1||!tokens[0]||tokens[0].length>2048)return authFailure(400);
  const response=await auth.handler(providerRequest(request));
  if(response.status>=300&&response.status<400){
    const location=response.headers.get('Location');
    if(!location)return authFailure(503);
    const target=new URL(location,localAuthOrigin);
    if(target.origin!==localAuthOrigin||target.pathname!=='/')return authFailure(403);
    const destination=target.searchParams.has('error')?'/?auth=verification_failed':'/?auth=verified';
    const headers=new Headers({Location:destination,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
    return new Response(null,{status:303,headers});
  }
  return response.ok?authReply(200,{verified:true}):providerFailure(response);
}
const publicGet=['/api/auth/session','/api/auth/verify-email'];
const publicPost=['/api/auth/sign-up/email','/api/auth/sign-in/email','/api/auth/sign-out'];

/** The raw provider is never mounted. Only these deliberately guarded local routes
 * are available; password recovery and external activation are separate gates. */
export async function handleLocalAuth(request:Request,env:AuthBindings|undefined){
  const path=new URL(request.url).pathname;
  if(!publicGet.includes(path)&&!publicPost.includes(path))return authFailure(404);
  const config=localAuthConfig(env,request);
  if(!config)return authFailure(503);
  try{
    const auth=createLocalAuthProvider(config);
    if(publicGet.includes(path)){
      if(request.method!=='GET')return authFailure(405);
      if(path==='/api/auth/session')return await session(auth,request);
      return await verifyEmail(auth,request);
    }
    if(request.method!=='POST')return authFailure(405);
    if(!trustedMutation(request))return authFailure(403);
    if(path==='/api/auth/sign-up/email')return await signup(auth,request);
    if(path==='/api/auth/sign-in/email')return await signIn(auth,config.db,request);
    return await signOut(auth,request);
  }catch{return authFailure(503)}
}
