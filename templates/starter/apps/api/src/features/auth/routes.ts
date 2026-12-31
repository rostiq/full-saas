import { z } from 'zod';
import { credentialSchema,signupSchema,authIdentitySchema,recoveryRequestSchema,recoveryCompletionSchema,type Credential } from '@full-saas/contracts';
import { localAuthConfig,localAuthOrigin,type AuthBindings } from './config';
import { createLocalAuthProvider,type LocalAuthProvider } from './provider';
import { claimRecovery,completedRecovery } from './recovery';
import { verifiedSession,verifiedSessionPredicate,activeAccessPredicate } from './authorization';
import { authFailure,authReply,providerRequest,readAuthJson,trustedMutation } from './http';


const loginResult=z.object({token:z.string().min(1).max(512),user:authIdentitySchema});
const accountRevision=z.object({id:z.string().min(1).max(128),credential_revision:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)});

async function revision(db:D1Database,email:string){
  const row=await db.prepare(`SELECT u.id,u.credential_revision FROM "user" u WHERE u.email=? AND ${activeAccessPredicate}`).bind(email).first();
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
async function session(auth:LocalAuthProvider,db:D1Database,request:Request){
  const identity=await verifiedSession(auth,request);
  if(!identity)return authFailure(401);
  const row=await db.prepare(`SELECT 1 AS allowed FROM session s JOIN "user" u ON u.id=s.userId
    WHERE ${verifiedSessionPredicate}`).bind(identity.sessionId,identity.user.id,identity.user.email).first<{allowed:number}>();
  return row?.allowed===1?authReply(200,{user:identity.user}):authFailure(401);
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
async function requestRecovery(auth:LocalAuthProvider,request:Request){
  const data=await readAuthJson(request);
  if(!data.ok)return authFailure(data.status);
  const parsed=recoveryRequestSchema.safeParse(data.body);
  if(!parsed.success)return authFailure(400);
  const response=await auth.handler(providerRequest(request,{...parsed.data,redirectTo:'/'}));
  return response.ok?authReply(202,{accepted:true}):providerFailure(response);
}
async function resetPassword(config:NonNullable<ReturnType<typeof localAuthConfig>>,request:Request){
  const data=await readAuthJson(request);
  if(!data.ok)return authFailure(data.status);
  const parsed=recoveryCompletionSchema.safeParse(data.body);
  if(!parsed.success)return authFailure(400);
  const claim=await claimRecovery(config.db,parsed.data.token);
  if(!claim)return authFailure(401);
  const auth=createLocalAuthProvider({...config,recovery:claim});
  try{
    const response=await auth.handler(providerRequest(request,parsed.data));
    // A success response alone is not evidence of a password mutation.
    if(await completedRecovery(config.db,claim))return authReply(200,{reset:true});
    return response.ok?authFailure(503):providerFailure(response);
  }catch{
    // A lost response may have followed the exact committed terminal operation.
    return await completedRecovery(config.db,claim)?authReply(200,{reset:true}):authFailure(503);
  }
}
async function checkAdmin(auth:LocalAuthProvider,db:D1Database,request:Request){
  const identity=await verifiedSession(auth,request);
  if(!identity)return authFailure(401);
  // Recheck the exact verified session and explicit administrator grant together.
  // This read is a proof endpoint, not sufficient authority for future writes.
  const row=await db.prepare(`SELECT 1 AS allowed FROM app_account_access g
    JOIN "user" u ON u.id=g.user_id JOIN session s ON s.userId=u.id
    WHERE g.role='admin' AND g.state='active' AND ${verifiedSessionPredicate}`)
    .bind(identity.sessionId,identity.user.id,identity.user.email).first<{allowed:number}>();
  return row?.allowed===1?authReply(200,{authorized:true}):authFailure(403);
}
const publicGet=['/api/auth/session','/api/auth/verify-email','/api/auth/admin'];
const publicPost=['/api/auth/sign-up/email','/api/auth/sign-in/email','/api/auth/sign-out','/api/auth/request-password-reset','/api/auth/reset-password'];
async function dispatchMutation(config:NonNullable<ReturnType<typeof localAuthConfig>>,auth:LocalAuthProvider,request:Request,path:string){
  if(path==='/api/auth/request-password-reset')return requestRecovery(auth,request);
  if(path==='/api/auth/reset-password')return resetPassword(config,request);
  if(path==='/api/auth/sign-up/email')return signup(auth,request);
  if(path==='/api/auth/sign-in/email')return signIn(auth,config.db,request);
  return signOut(auth,request);
}

/** The raw provider is never mounted. Only these deliberately guarded local routes
 * are available; external activation remains a separate gate. */
export async function handleLocalAuth(request:Request,env:AuthBindings|undefined){
  const path=new URL(request.url).pathname;
  if(!publicGet.includes(path)&&!publicPost.includes(path))return authFailure(404);
  const config=localAuthConfig(env,request);
  if(!config)return authFailure(503);
  try{
    const auth=createLocalAuthProvider(config);
    if(publicGet.includes(path)){
      if(request.method!=='GET')return authFailure(405);
      if(path==='/api/auth/session')return await session(auth,config.db,request);
      if(path==='/api/auth/admin')return await checkAdmin(auth,config.db,request);
      return await verifyEmail(auth,request);
    }
    if(request.method!=='POST')return authFailure(405);
    if(!trustedMutation(request))return authFailure(403);
    return await dispatchMutation(config,auth,request,path);
  }catch{return authFailure(503)}
}
