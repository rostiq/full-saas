function replace(content:string,before:string,after:string){
  const first=content.indexOf(before);
  if(first<0||content.indexOf(before,first+before.length)>=0)throw Error('Two-factor integration anchor missing or ambiguous.');
  return content.slice(0,first)+after+content.slice(first+before.length);
}
export function twoFactorManifest(file:string,content:string):string{
  switch(file){
    case 'apps/api/src/features/auth/provider.ts':{
      const imported="import { twoFactor } from 'better-auth/plugins';\nimport { factorChallengeSeconds } from './factor-config';\n"+content;
      const plugin="twoFactor({issuer:'FullSaaS',twoFactorCookieMaxAge:factorChallengeSeconds})";
      return imported.includes('plugins:flow?[flow.plugin]:[]')?replace(imported,'plugins:flow?[flow.plugin]:[]','plugins:[...(flow?[flow.plugin]:[]),'+plugin+']'):replace(imported,'  return betterAuth({','  return betterAuth({\n    plugins:['+plugin+'],');
    }
    case 'apps/api/src/features/auth/routes.ts':{
      let result="import { factorSignInRequest,handleFactorPrimary,handleFactorRoute,isFactorRoute } from './factor';\n"+content;
      result=replace(result,"auth.handler(providerRequest(request,credential))","auth.handler(factorSignInRequest(request,credential))");
      result=replace(result,"  const data=loginResult.safeParse(await response.json());",`  return finishPrimaryLogin(db,credential,response,before);
}
async function finishPrimaryLogin(db:D1Database,credential:Credential,response:Response,before:Awaited<ReturnType<typeof revision>>){
  const body:unknown=await response.json();
  const factor=await handleFactorPrimary(db,response,body,before.success?before.data:null);
  if(factor)return factor;
  const data=loginResult.safeParse(body);`);
      if(!result.includes("response.headers.get('X-Retry-After')"))result=replace(result,"response.headers.get('Retry-After')","response.headers.get('Retry-After')??response.headers.get('X-Retry-After')");
      result=replace(result,"export async function handleLocalAuth(","async function handleCoreLocalAuth(");
      return result+`
export async function handleLocalAuth(request:Request,env:AuthBindings|undefined){
  const path=new URL(request.url).pathname;
  if(!isFactorRoute(path))return handleCoreLocalAuth(request,env);
  const config=localAuthConfig(env,request);
  if(!config)return authFailure(503);
  try{return await handleFactorRoute(config,createLocalAuthProvider(config),request,path)}
  catch{return authFailure(503)}
}
`;
    }
    case 'apps/web/src/features/auth/api.ts':{
      let result=replace(content,"import type { z } from 'zod';","import { z } from 'zod';");
      result=replace(result,"async function request<T>","export async function request<T>");
      result=replace(result,"const invalid={ok:false,reason:'invalid'} as const;","const invalid={ok:false,reason:'invalid'} as const;\nexport const factorChallengeSchema=z.object({requiresTwoFactor:z.literal(true)}).strict();");
      return replace(result,"request('/api/auth/sign-in/email',authIdentityResponseSchema,parsed.data)","request('/api/auth/sign-in/email',z.union([authIdentityResponseSchema,factorChallengeSchema]),parsed.data)");
    }
    case 'apps/web/src/features/auth/AuthPanel.tsx':{
      let result=replace(content,"import { submitAuth } from './api';","import { submitAuth,factorChallengeSchema } from './api';\nimport { FactorLogin } from './FactorLogin';");
      result=replace(result,"  const [done,setDone]=useState(false);","  const [done,setDone]=useState(false);\n  const [factor,setFactor]=useState(false);");
      result=replace(result,"      form.reset();setToken(null);setDone(true);","      if(factorChallengeSchema.safeParse(result.data).success){form.reset();setFactor(true);return}\n      form.reset();setToken(null);setDone(true);");
      result=replace(result,"  const unavailableReset=",`  function restartFactor(){setFactor(false);setError(null)}
  if(factor)return <Card className="mx-auto max-w-md" aria-labelledby="auth-heading">
    <h1 className="text-2xl font-bold" id="auth-heading">{copy.factorTitle}</h1>
    <FactorLogin copy={copy} onCancel={restartFactor}/>
  </Card>;
  const unavailableReset=`);
      return result;
    }
    case 'apps/web/src/features/auth/messages.ts':{
      const en=`  factorTitle:'Two-factor authentication',factorPrompt:'Enter a code from your authenticator or a one-use backup code.',factorCode:'Authenticator code',factorBackup:'Backup code',factorVerify:'Verify code',factorUseBackup:'Use backup code',factorUseApp:'Use authenticator',factorRestart:'Start sign-in again',factorUnavailable:'Two-factor setup is unavailable for this identity.',factorSetup:'Set up two-factor authentication',factorDisable:'Disable two-factor authentication',factorEnabled:'Two-factor authentication is enabled.',factorDisabled:'Two-factor authentication is not enabled.',factorScan:'Add the account to your authenticator app using the setup link or manual secret.',factorOpenApp:'Open authenticator',factorSecret:'Authenticator secret',factorBackupTitle:'Backup codes',factorBackupHint:'Save these one-use codes securely offline before you confirm. They will not be displayed again after confirmation.',factorSaved:'Two-factor settings saved.',factorCancel:'Cancel setup',`;
      const uk=`  factorTitle:'Двофакторна автентифікація',factorPrompt:'Введіть код із застосунку автентифікації або одноразовий резервний код.',factorCode:'Код автентифікатора',factorBackup:'Резервний код',factorVerify:'Підтвердити код',factorUseBackup:'Використати резервний код',factorUseApp:'Використати автентифікатор',factorRestart:'Почати вхід знову',factorUnavailable:'Двофакторне налаштування недоступне для цієї особи.',factorSetup:'Налаштувати двофакторну автентифікацію',factorDisable:'Вимкнути двофакторну автентифікацію',factorEnabled:'Двофакторну автентифікацію ввімкнено.',factorDisabled:'Двофакторну автентифікацію не ввімкнено.',factorScan:'Додайте акаунт до застосунку автентифікації за посиланням або введіть секрет вручну.',factorOpenApp:'Відкрити автентифікатор',factorSecret:'Секрет автентифікатора',factorBackupTitle:'Резервні коди',factorBackupHint:'Збережіть ці одноразові коди надійно офлайн до підтвердження. Після підтвердження вони більше не відображатимуться.',factorSaved:'Налаштування двофакторної автентифікації збережено.',factorCancel:'Скасувати налаштування',`;
      return replace(replace(content,"  navigation:'Account',",en+"\n  navigation:'Account',"),"  navigation:'Акаунт',",uk+"\n  navigation:'Акаунт',");
    }
    case 'apps/web/src/features/profile/ProfilePanel.tsx':{
      const imported="import { FactorSettings } from '../auth/FactorSettings';\n"+content;
      return replace(imported,'href="/forgot-password">{authCopy.forgot}</a>','href="/forgot-password">{authCopy.forgot}</a>\n    <FactorSettings copy={authCopy}/>');
    }
    case 'tests/auth-local.test.ts':{
      const names=['0015_admin_approval.sql','0014_team_invites.sql','0013_tenant_isolation.sql','0012_google_identity.sql','0011_webhook_receipts.sql','0010_usage_analytics.sql','0009_api_keys.sql','0008_private_storage.sql','0007_notification_reads.sql'];
      let result=content;
      for(const target of ['db','upgrade']){
        const indent=target==='db'?'  ':'    ';
        const anchors=names.map(name=>"await migrate("+target+",['"+name+"']);").concat(target==='db'?'await migrate(db,migrations);':'await migrate(upgrade,migrations.slice(-1));');
        const last=anchors.find(anchor=>result.includes(indent+anchor));
        if(!last)throw Error('Two-factor migration anchor missing.');
        result=replace(result,indent+last,indent+last+"\n"+indent+"await migrate("+target+",['0016_two_factor.sql']);");
      }
      return result;
    }
    case 'tests/auth-ui.spec.ts':{
      const imported="import { proveFactorBrowser } from './two-factor-browser';\n"+content;
      const timeout=imported.includes('test.setTimeout(90000)')?'test.setTimeout(90000)':'test.setTimeout(60000)';
      return replace(replace(imported,timeout,'test.setTimeout(120000)'),"  }finally{await second.close()}\n});","  }finally{await second.close()}\n  await proveFactorBrowser(page,email,newPassword);\n});");
    }
    case 'scripts/local-restore-proof.mjs':{
      let result=replace(content,"import { hashPassword,verifyPassword } from 'better-auth/crypto';","import { hashPassword,verifyPassword,symmetricEncrypt,symmetricDecrypt } from 'better-auth/crypto';");
      result=replace(result,'const seedFor=hash=>`','const seedFor=(hash,factorCipher,backupCipher)=>`');
      const seedEnd="\n`;\nconst snapshotQuery=";
      const factorSeed=`\nINSERT INTO session(id,expiresAt,token,createdAt,updatedAt,userId)
  VALUES('fixture-factor-session','2030-01-01T00:00:00Z','synthetic-factor-session',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,'fixture-admin');
INSERT INTO app_two_factor_operation(user_id,session_id,credential_revision,operation_id,purpose,created_at)
  VALUES('fixture-admin','fixture-factor-session',0,'fixture-factor-enrollment','confirm',1735689600000);
INSERT INTO "twoFactor"(id,secret,backupCodes,userId,verified) VALUES('fixture-factor','\${factorCipher.replaceAll("'","''")}','\${backupCipher.replaceAll("'","''")}','fixture-admin',0);
INSERT INTO app_two_factor_enrollment(user_id,credential_revision) VALUES('fixture-admin',0);
UPDATE "user" SET twoFactorEnabled=1 WHERE id='fixture-admin';
DELETE FROM app_two_factor_operation WHERE user_id='fixture-admin' AND operation_id='fixture-factor-enrollment';`;
      result=replace(result,seedEnd,factorSeed+seedEnd);
      result=replace(result,'  (SELECT count(*) FROM d1_migrations) AS migrations,','  (SELECT count(*) FROM d1_migrations) AS migrations,\n  (SELECT count(*) FROM "twoFactor" WHERE userId=\'fixture-admin\' AND verified=1) AS factorCount,\n  (SELECT twoFactorEnabled FROM "user" WHERE id=\'fixture-admin\') AS factorEnabled,\n  (SELECT credential_revision FROM "user" WHERE id=\'fixture-admin\') AS factorRevision,');
      result=replace(result,'row.sessions!==0','row.sessions!==0||row.factorCount!==1||row.factorEnabled!==1||row.factorRevision!==1');
      result=replace(result,'    writeFileSync(seedFile,seedFor(hash),{flag:\'wx\',mode:0o600});',`    const key=randomUUID()+randomUUID(),factorSecret=randomUUID(),backupSecret=randomUUID();
    const factorCipher=await symmetricEncrypt({key,data:factorSecret}),backupCipher=await symmetricEncrypt({key,data:backupSecret});
    writeFileSync(seedFile,seedFor(hash,factorCipher,backupCipher),{flag:'wx',mode:0o600});`);
      const proof="    await credentialProof(target,password,hash);";
      result=replace(result,proof,proof+`\n    const factors=JSON.parse(run(target,['d1','execute','DB','--local','--json','--command',"SELECT secret,backupCodes FROM twoFactor WHERE id='fixture-factor'"],'verify synthetic factor ciphertext'));
    const saved=factors[0]?.results?.[0];
    if(!saved||saved.secret!==factorCipher||saved.backupCodes!==backupCipher||await symmetricDecrypt({key,data:saved.secret})!==factorSecret||await symmetricDecrypt({key,data:saved.backupCodes})!==backupSecret)throw new ProofFailure('Synthetic factor restore verification failed.');
    denied(target,"UPDATE user SET twoFactorEnabled=0 WHERE id='fixture-admin'",'two factor transition not authorized');`);
      return result;
    }
    default:return content;
  }
}
