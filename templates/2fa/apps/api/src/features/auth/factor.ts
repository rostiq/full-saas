import { z } from 'zod';
import { authIdentitySchema,credentialSchema } from '@full-saas/contracts';
import { authFailure,authReply,readAuthJson,trustedMutation,trustedRead } from './http';
import { verifiedSession,type VerifiedSession,verifiedSessionPredicate } from './authorization';
import type { LocalAuthProvider } from './provider';
import { challengeDigest,primaryChallengeHeaders,requestChallenge,responseChallenge,requestSessionCookie,scopedProviderRequest,verifiedCookieHeaders } from './factor-cookie';
import { claimTotp,consistentFactor,consumeChallenge,enrollmentCurrent,factorAccount,lockOperation,markEnrollment,readChallenge,saveChallenge,unlockOperation,type FactorAccount } from './factor-store';

const password=credentialSchema.pick({password:true}).strict();
const totp=z.string().regex(/^\d{6}$/);
const prove=z.object({method:z.enum(['totp','backup']),code:z.string().min(6).max(64)}).strict()
  .refine(value=>value.method==='totp'?totp.safeParse(value.code).success:/^[A-Za-z0-9-]{6,64}$/.test(value.code));
const confirm=z.object({code:totp}).strict();
const remove=password.extend({code:totp}).strict();
const providerIdentity=z.object({token:z.string().min(1).max(512),user:authIdentitySchema});
const providerRedirect=z.object({twoFactorRedirect:z.literal(true),twoFactorMethods:z.array(z.string()).max(4)});
const enrollment=z.object({method:z.literal('totp'),totpURI:z.string().startsWith('otpauth://totp/').max(2048),backupCodes:z.array(z.string().regex(/^[A-Za-z0-9-]{6,64}$/)).min(1).max(20)});
const factorRoutes=['/api/auth/2fa/status','/api/auth/2fa/setup','/api/auth/2fa/confirm','/api/auth/2fa/disable','/api/auth/2fa/verify'];
export const isFactorRoute=(path:string)=>factorRoutes.includes(path);
type Config={db:D1Database;secret:string};

function denied(response:Response){
  if(response.status===429){
    const headers=new Headers(),retry=response.headers.get('Retry-After')??response.headers.get('X-Retry-After');
    if(retry&&/^\d{1,4}$/.test(retry))headers.set('Retry-After',retry);
    return authReply(429,{error:{code:'RATE_LIMITED',message:'Retry later'}},headers);
  }
  return authFailure(response.status>=500?503:401);
}
async function providerPost(auth:LocalAuthProvider,request:Request,path:string,body:unknown,cookie?:string){
  return auth.handler(scopedProviderRequest(request,path,body,cookie)).catch(()=>null);
}
export function factorSignInRequest(request:Request,credential:unknown){
  // No incoming trust-device, session, or stale challenge cookie participates
  // in the primary credential check. Always require a fresh second factor.
  return scopedProviderRequest(request,'sign-in/email',credential);
}
export async function handleFactorPrimary(db:D1Database,response:Response,body:unknown,before:{id:string;credential_revision:number}|null){
  if(!before)return null;
  const current=await factorAccount(db,before.id);
  const parsed=providerRedirect.safeParse(body);
  if(!current||current.credential_revision!==before.credential_revision||!consistentFactor(current))return rejectPrimary(db,body);
  if(current.twoFactorEnabled===0)return parsed.success?authFailure(401):null;
  // An enabled account may not complete primary login even if the provider
  // unexpectedly returns a normal session instead of a challenge.
  if(!parsed.success||!parsed.data.twoFactorMethods.includes('totp')){
    return rejectPrimary(db,body);
  }
  const cookie=responseChallenge(response);
  if(!cookie||!await saveChallenge(db,current,await challengeDigest(cookie.value)))return authFailure(401);
  return authReply(200,{requiresTwoFactor:true},primaryChallengeHeaders(cookie.header));
}
async function rejectPrimary(db:D1Database,body:unknown){
  const identity=providerIdentity.safeParse(body);if(identity.success)await discard(db,identity.data.token,identity.data.user.id);
  return authFailure(401);
}
async function discard(db:D1Database,token:string,userId:string){
  await db.prepare('DELETE FROM session WHERE token=? AND userId=?').bind(token,userId).run();
}
async function validSession(db:D1Database,identity:VerifiedSession){
  return (await db.prepare(`SELECT 1 AS allowed FROM session s JOIN "user" u ON u.id=s.userId WHERE ${verifiedSessionPredicate}`)
    .bind(identity.sessionId,identity.user.id,identity.user.email).first())?.allowed===1;
}
async function finishLogin(config:Config,response:Response,challengeDigestValue:string,challenge:NonNullable<Awaited<ReturnType<typeof readChallenge>>>,method:'totp'|'backup',code:string){
  const parsed=providerIdentity.safeParse(await response.json());
  if(!parsed.success)return authFailure(503);
  const {token,user}=parsed.data;
  if(user.id!==challenge.user_id||!await consumeChallenge(config.db,challengeDigestValue,challenge)
    ||(method==='totp'&&!await claimTotp(config.db,config.secret,user.id,code))){
    await discard(config.db,token,user.id);return authFailure(401);
  }
  const current=await factorAccount(config.db,user.id);
  if(!current||!consistentFactor(current)||current.twoFactorEnabled!==1||current.credential_revision!==challenge.credential_revision){
    await discard(config.db,token,user.id);return authFailure(401);
  }
  const headers=verifiedCookieHeaders(response,true);
  if(!headers.getSetCookie().some(cookie=>cookie.startsWith('better-auth.session_token='))){await discard(config.db,token,user.id);return authFailure(503)}
  return authReply(200,{user},headers);
}
async function verifyChallenge(config:Config,auth:LocalAuthProvider,request:Request,input:unknown){
  const parsed=prove.safeParse(input),cookie=requestChallenge(request);
  if(!parsed.success)return authFailure(400);
  if(!cookie)return authFailure(401);
  const digest=await challengeDigest(cookie),challenge=await readChallenge(config.db,digest);
  if(!challenge)return authFailure(401);
  const {method,code}=parsed.data;
  const response=await providerPost(auth,request,method==='totp'?'two-factor/verify-totp':'two-factor/verify-backup-code',{code,trustDevice:false},cookie);
  if(!response)return authFailure(503);
  return response.ok?finishLogin(config,response,digest,challenge,method,code):denied(response);
}
type MutationContext={config:Config;auth:LocalAuthProvider;request:Request;identity:VerifiedSession;account:FactorAccount;cookie:string;operation:string};
async function setupFactor(ctx:MutationContext,input:unknown){
  const parsed=password.safeParse(input);if(!parsed.success)return authFailure(400);
  if(ctx.account.twoFactorEnabled!==0)return authFailure(409);
  const response=await providerPost(ctx.auth,ctx.request,'two-factor/enable',{...parsed.data,method:'totp'},ctx.cookie);
  if(!response)return authFailure(503);
  if(!response.ok)return denied(response);
  const data=enrollment.safeParse(await response.json());
  if(!data.success||!await markEnrollment(ctx.config.db,ctx.account,ctx.operation))return authFailure(503);
  return authReply(200,{totpURI:data.data.totpURI,backupCodes:data.data.backupCodes});
}
async function confirmFactor(ctx:MutationContext,input:unknown){
  const parsed=confirm.safeParse(input);if(!parsed.success)return authFailure(400);
  if(ctx.account.twoFactorEnabled!==0||!await enrollmentCurrent(ctx.config.db,ctx.account))return authFailure(409);
  const response=await providerPost(ctx.auth,ctx.request,'two-factor/verify-totp',{...parsed.data,trustDevice:false},ctx.cookie);
  if(!response)return authFailure(503);
  if(!response.ok)return denied(response);
  const current=await factorAccount(ctx.config.db,ctx.account.id);
  if(!current||current.twoFactorEnabled!==1||current.verified!==1||current.credential_revision!==ctx.account.credential_revision+1)return authFailure(503);
  if(!await claimTotp(ctx.config.db,ctx.config.secret,current.id,parsed.data.code))return authFailure(503);
  return authReply(200,{enabled:true},verifiedCookieHeaders(response));
}
async function disableFactor(ctx:MutationContext,input:unknown){
  const parsed=remove.safeParse(input);if(!parsed.success)return authFailure(400);
  if(ctx.account.twoFactorEnabled!==1)return authFailure(409);
  const checked=await providerPost(ctx.auth,ctx.request,'two-factor/verify-totp',{code:parsed.data.code,trustDevice:false},ctx.cookie);
  if(!checked)return authFailure(503);
  if(!checked.ok)return denied(checked);
  if(!await claimTotp(ctx.config.db,ctx.config.secret,ctx.account.id,parsed.data.code))return authFailure(401);
  const response=await providerPost(ctx.auth,ctx.request,'two-factor/disable',{password:parsed.data.password},ctx.cookie);
  if(!response)return authFailure(503);
  if(!response.ok)return denied(response);
  const current=await factorAccount(ctx.config.db,ctx.account.id);
  if(!current||current.twoFactorEnabled!==0||current.verified!==null||current.credential_revision!==ctx.account.credential_revision+1)return authFailure(503);
  return authReply(200,{enabled:false},verifiedCookieHeaders(response));
}
async function factorStatus(config:Config,auth:LocalAuthProvider,request:Request){
  if(request.method!=='GET')return authFailure(405);
  if(!trustedRead(request))return authFailure(403);
  const identity=await verifiedSession(auth,request);
  if(!identity||!await validSession(config.db,identity))return authFailure(401);
  const account=await factorAccount(config.db,identity.user.id);
  return account?authReply(200,{available:consistentFactor(account),enabled:account.twoFactorEnabled===1}):authReply(200,{available:false,enabled:false});
}
async function factorOperation(config:Config,auth:LocalAuthProvider,request:Request,path:string,input:unknown){
  const identity=await verifiedSession(auth,request),cookie=requestSessionCookie(request);
  if(!identity||!cookie||!await validSession(config.db,identity))return authFailure(401);
  const account=await factorAccount(config.db,identity.user.id);
  if(!account||!consistentFactor(account))return authFailure(403);
  const purpose=path.endsWith('/setup')?'setup':path.endsWith('/confirm')?'confirm':'disable';
  const operation=await lockOperation(config.db,identity,account.credential_revision,purpose);
  if(!operation)return authFailure(409);
  const ctx={config,auth,request,identity,account,cookie,operation};
  try{return await runFactorOperation(ctx,purpose,input)}
  finally{await unlockOperation(config.db,account.id,operation)}
}
function runFactorOperation(ctx:MutationContext,purpose:'setup'|'confirm'|'disable',input:unknown){
  if(purpose==='setup')return setupFactor(ctx,input);
  if(purpose==='confirm')return confirmFactor(ctx,input);
  return disableFactor(ctx,input);
}
export async function handleFactorRoute(config:Config,auth:LocalAuthProvider,request:Request,path:string){
  if(path==='/api/auth/2fa/status')return factorStatus(config,auth,request);
  if(request.method!=='POST')return authFailure(405);
  if(!trustedMutation(request))return authFailure(403);
  const input=await readAuthJson(request);if(!input.ok)return authFailure(input.status);
  if(path==='/api/auth/2fa/verify')return verifyChallenge(config,auth,request,input.body);
  return factorOperation(config,auth,request,path,input.body);
}
