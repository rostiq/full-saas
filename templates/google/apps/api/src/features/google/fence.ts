import { z } from 'zod';
import { genericOAuth } from 'better-auth/plugins';
import { googleAuthorizationURL,googleDiscoveryURL,googleIssuer,googleTokenURL,type GoogleConfig } from './config';
import { localAuthOrigin } from '../auth/config';

const claimsSchema=z.object({sub:z.string().regex(/^[A-Za-z0-9_-]{1,128}$/u),iss:z.literal(googleIssuer),aud:z.string(),
  azp:z.string().optional(),email:z.email().max(320),email_verified:z.literal(true),name:z.string().trim().min(1).max(80).optional(),
  nonce:z.string().min(16).max(256),iat:z.number().int().positive(),exp:z.number().int().positive()});
type Fence={subject:string;email:string;userId:string|null;revision:number};
type Row={id:string;email:string;revision:number;verified:number;state:string};
function readVerifiedClaims(token:string,clientId:string){
  // genericOAuth requires verified discovery/JWKS, verifies the ID token and the
  // stored authorization-request nonce BEFORE this callback. Missing ID token is rejected.
  try{
    const payload=token.split('.')[1];
    if(!payload||payload.length>8192)return null;
    const bytes=Uint8Array.from(atob(payload.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
    const claims=claimsSchema.parse(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)));
    const now=Math.floor(Date.now()/1000);
    if(claims.aud!==clientId||(claims.azp&&claims.azp!==clientId)||claims.exp<=now||claims.iat>now+60||claims.iat<now-600)return null;
    return claims;
  }catch{return null}
}
async function captureFence(db:D1Database,subject:string,email:string):Promise<Fence|null>{
  const existing=await db.prepare(`SELECT u.id,u.email,u.credential_revision AS revision,u.emailVerified AS verified,a.state
    FROM account p JOIN "user" u ON u.id=p.userId JOIN app_account_access a ON a.user_id=u.id
    WHERE p.providerId='google' AND p.accountId=?`).bind(subject).first<Row>();
  if(existing){
    if(existing.email!==email||existing.verified!==1||existing.state!=='active')return null;
    return {subject,email,userId:existing.id,revision:existing.revision};
  }
  // Same-email is not proof of provider ownership. No implicit link or merge.
  if(await db.prepare('SELECT id FROM "user" WHERE email=?').bind(email).first())return null;
  return {subject,email,userId:null,revision:0};
}
export function googleFlow(db:D1Database,config:GoogleConfig){
  let fence:Fence|null=null;
  const plugin=genericOAuth({config:[{
    providerId:'google',clientId:config.clientId,clientSecret:config.clientSecret,
    discoveryUrl:googleDiscoveryURL,authorizationUrl:googleAuthorizationURL,tokenUrl:googleTokenURL,requireIdTokenVerification:true,
    pkce:true,scopes:['openid','email','profile'],accessType:'online',prompt:'select_account',
    redirectURI:localAuthOrigin+'/api/auth/callback/google',
    requireEmailVerification:true,overrideUserInfo:false,disableProviderLogout:true,
    async getUserInfo(tokens){
      if(!tokens.idToken)return null;
      const claims=readVerifiedClaims(tokens.idToken,config.clientId);
      if(!claims)return null;
      const email=claims.email.toLowerCase();
      fence=await captureFence(db,claims.sub,email);
      return fence?{id:claims.sub,sub:claims.sub,email,emailVerified:true,name:claims.name??'Google user'}:null;
    },
  }]});
  async function sessionFence(userId:string){
    if(!fence||(fence.userId!==null&&fence.userId!==userId))return null;
    // The optional migration reasserts subject, email, active access and revision atomically at INSERT.
    return {googleSubject:fence.subject,googleRevision:fence.revision,googleEmail:fence.email};
  }
  return {plugin,sessionFence};
}
