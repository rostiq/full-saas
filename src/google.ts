function replace(content:string,before:string,after:string):string{
  const first=content.indexOf(before);
  if(first<0||content.indexOf(before,first+before.length)>=0)throw Error('Google integration anchor missing or ambiguous.');
  return content.slice(0,first)+after+content.slice(first+before.length);
}
function migration(content:string,target:'db'|'upgrade'){
  const indent=target==='db'?'  ':'    ';
  const base=target==='db'?'await migrate(db,migrations);':'await migrate(upgrade,migrations.slice(-1));';
  const candidates=['0011_webhook_receipts.sql','0010_usage_analytics.sql','0009_api_keys.sql','0008_private_storage.sql','0007_notification_reads.sql'].map(file=>"await migrate("+target+",['"+file+"']);").concat(base);
  const anchor=candidates.find(candidate=>content.includes(indent+candidate));
  if(!anchor)throw Error('Google migration anchor missing.');
  return replace(content,indent+anchor,indent+anchor+"\n"+indent+"await migrate("+target+",['0012_google_identity.sql']);");
}
function provider(content:string){
  const types=replace(content,"type ProviderConfig={db:D1Database;secret:string;recovery?:RecoveryClaim};","import { googleFlow } from '../google/fence';\nimport type { GoogleConfig } from '../google/config';\n\ntype ProviderConfig={db:D1Database;secret:string;recovery?:RecoveryClaim;google?:GoogleConfig};");
  const config=replace(types,"export function createLocalAuthProvider({db,secret,recovery}:ProviderConfig){\n  return betterAuth({","export function createLocalAuthProvider({db,secret,recovery,google}:ProviderConfig){\n  const flow=google?googleFlow(db,google):null;\n  return betterAuth({\n    plugins:flow?[flow.plugin]:[],");
  const account=replace(config,"account:{additionalFields:","account:{accountLinking:{enabled:false,disableImplicitLinking:true},storeAccountCookie:false,updateAccountOnSignIn:false,storeStateStrategy:'database',skipStateCookieCheck:false,additionalFields:");
  const creation=replace(account,"create:{async before(account){if(recovery&&account.providerId==='credential')throw Error('Recovery must not create a credential')}}","create:{async before(account){\n        if(recovery&&account.providerId==='credential')throw Error('Recovery must not create a credential');\n        if(account.providerId==='google'){\n          if(!flow)throw Error('Google flow required');\n          return {data:{...account,accessToken:null,refreshToken:null,idToken:null,accessTokenExpiresAt:null,refreshTokenExpiresAt:null,password:null}};\n        }\n      }}");
  const hooks=replace(creation,"    }},\n    emailVerification:","    },session:{create:{async before(session){\n      if(!flow)return;\n      const fence=await flow.sessionFence(session.userId);\n      return fence?{data:{...session,...fence}}:false;\n    }}}},\n    emailVerification:");
  return replace(hooks,"session:{cookieCache:{enabled:false}}","session:{cookieCache:{enabled:false},additionalFields:{\n      googleSubject:{type:'string',required:false,input:false,returned:false,fieldName:'google_subject'},\n      googleRevision:{type:'number',required:false,input:false,returned:false,fieldName:'google_revision'},\n      googleEmail:{type:'string',required:false,input:false,returned:false,fieldName:'google_email'},\n    }}");
}
export function googleManifest(file:string,content:string):string{
  switch(file){
    case 'packages/contracts/src/index.ts':
      return content+"\nexport { googleStatusSchema,googleStartSchema } from './google';\n";
    case 'apps/api/src/features/auth/config.ts':
      return replace(content,"BETTER_AUTH_SECRET?:string","BETTER_AUTH_SECRET?:string;FULL_SAAS_GOOGLE_ENABLED?:string;FULL_SAAS_GOOGLE_CLIENT_ID?:string;FULL_SAAS_GOOGLE_CLIENT_SECRET?:string");
    case 'apps/api/src/features/auth/provider.ts':
      return provider(content);
    case 'apps/api/src/app.ts':{
      const imported=replace(content,"import { handleLocalAuth } from './features/auth/routes';","import { handleLocalAuth } from './features/auth/routes';\nimport { googleStartRoute,googleStatusRoute,googleCallbackRoute } from './features/google/routes';");
      const anchor="  app.all('/api/auth/*', context=>handleLocalAuth(context.req.raw,context.env));";
      return replace(imported,anchor,"  app.all('/api/auth/google/status',context=>googleStatusRoute(context.req.raw,context.env));\n  app.all('/api/auth/google/start',context=>googleStartRoute(context.req.raw,context.env));\n  app.all('/api/auth/callback/google',context=>googleCallbackRoute(context.req.raw,context.env));\n"+anchor);
    }
    case 'apps/web/src/features/auth/api.ts':{
      const imported=replace(content,"import type { z } from 'zod';","import { googleStatusSchema,googleStartSchema } from '@full-saas/contracts';\nimport type { z } from 'zod';");
      const anchor="export const signOut=()=>request('/api/auth/sign-out',authLogoutResponseSchema,{});";
      return replace(imported,anchor,anchor+"\nexport const readGoogleStatus=()=>request('/api/auth/google/status',googleStatusSchema);\nexport const startGoogle=()=>request('/api/auth/google/start',googleStartSchema,{});");
    }
    case 'apps/web/src/features/auth/AuthPanel.tsx':{
      const imported=replace(content,"import { submitAuth } from './api';","import { submitAuth } from './api';\nimport { GoogleSignIn } from '../google/GoogleSignIn';");
      return replace(imported,"    <AuthLinks mode={mode} copy={copy}/>","    {mode==='login'&&<GoogleSignIn copy={copy}/>}\n    <AuthLinks mode={mode} copy={copy}/>");
    }
    case 'apps/web/src/features/auth/location.ts':{
      const union=replace(content,"notice:'verified'|'verificationFailed'|null","notice:'verified'|'verificationFailed'|'googleFailed'|null");
      const helper=replace(union,"export function initialAuthLocation(url:URL):InitialAuthLocation{","function authNotice(status:string|null):InitialAuthLocation['notice']{\n  if(status==='verified')return 'verified';\n  if(status==='verification_failed')return 'verificationFailed';\n  return status==='google_failed'?'googleFailed':null;\n}\nexport function initialAuthLocation(url:URL):InitialAuthLocation{");
      return replace(helper,"const notice=url.pathname==='/'?(status==='verified'?'verified':status==='verification_failed'?'verificationFailed':null):null;","const notice=url.pathname==='/'?authNotice(status):null;");
    }
    case 'apps/web/src/features/auth/messages.ts':
      return replace(replace(content,"  verified:'Email verified.","  googleSignIn:'Continue with Google',googleFailed:'Google sign-in could not be completed. Try again.',\n  verified:'Email verified."),"  verified:'Пошту підтверджено.","  googleSignIn:'Продовжити через Google',googleFailed:'Не вдалося увійти через Google. Спробуйте ще раз.',\n  verified:'Пошту підтверджено.");
    case 'tests/auth-local.test.ts':{
      const imported=replace(content,"import { authAdminResponseSchema,","import { proveGoogle } from './google-fixtures';\nimport { authAdminResponseSchema,");
      const result=migration(migration(imported,'db'),'upgrade');
      const anchor="    expect((await db.prepare('SELECT count(*) AS n FROM \"rateLimit\"').first())?.n).toBeGreaterThan(0);\n  });";
      return replace(result,anchor,anchor+"\n  it('proves signed Google OIDC, isolated identity and atomic session fence with synthetic Google transport',async()=>{\n    await db.prepare('DELETE FROM \"rateLimit\"').run();\n    await proveGoogle(app,env,origin,user.email,pauseSessionInsert);\n  },60_000);");
    }
    case 'scripts/worker-auth-proof.mjs':{
      const anchor="  const signup=await post('sign-up/email',user);";
      return replace(content,anchor,"  const googleStatus=await mf.dispatchFetch(prefix+'google/status');\n  assert.equal(googleStatus.status,200);assert.deepEqual(await googleStatus.json(),{enabled:false});\n  assert.equal((await post('google/start',{})).status,404);\n"+anchor);
    }
    case 'scripts/local-restore-proof.mjs':{
      const anchor="  last_operation_id='fixture-suspension',last_actor_user_id='fixture-admin' WHERE user_id='fixture-member';";
      let result=replace(content,anchor,anchor+"\nINSERT INTO \"user\"(id,name,email,emailVerified,createdAt,updatedAt) VALUES('fixture-google','Synthetic Google','google@example.invalid',1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);\nINSERT INTO account(id,accountId,providerId,userId,createdAt,updatedAt) VALUES('fixture-google-account','fixture-google-sub','google','fixture-google',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);");
      result=replace(result,'row.users!==2','row.users!==3');
      result=replace(result,'  (SELECT count(*) FROM app_access_audit) AS audit,','  (SELECT count(*) FROM app_access_audit) AS audit,\n  (SELECT count(*) FROM account WHERE providerId=\'google\' AND accountId=\'fixture-google-sub\' AND accessToken IS NULL AND refreshToken IS NULL AND idToken IS NULL) AS googleIdentity,');
      result=replace(result,'row.audit!==2','row.audit!==2||row.googleIdentity!==1');
      const denied="    denied(target,\"UPDATE app_access_audit SET next_state='active' WHERE operation_id='fixture-suspension'\",'access audit immutable');";
      return replace(result,denied,denied+"\n    denied(target,\"UPDATE account SET accessToken='invalid' WHERE id='fixture-google-account'\",'Google identity binding immutable');");
    }
    default:return content;
  }
}
