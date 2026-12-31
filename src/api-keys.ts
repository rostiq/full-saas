function replace(content:string,before:string,after:string):string{
  const first=content.indexOf(before);
  if(first<0||content.indexOf(before,first+before.length)>=0)throw Error('API key integration anchor missing or ambiguous.');
  return content.slice(0,first)+after+content.slice(first+before.length);
}
function migration(content:string,target:'db'|'upgrade'){
  const indent=target==='db'?'  ':'    ';
  const base=target==='db'?'await migrate(db,migrations);':'await migrate(upgrade,migrations.slice(-1));';
  const candidates=["await migrate("+target+",['0008_private_storage.sql']);","await migrate("+target+",['0007_notification_reads.sql']);",base];
  const anchor=candidates.find(candidate=>content.includes(indent+candidate));
  if(!anchor)throw Error('API key migration anchor missing.');
  return replace(content,indent+anchor,indent+anchor+"\n"+indent+"await migrate("+target+",['0009_api_keys.sql']);");
}
export function apiKeysManifest(file:string,content:string):string{
  switch(file){
    case 'packages/contracts/src/index.ts':
      return content+"\nexport { apiKeyMaxActive,apiKeyMaxRetained,apiKeyLifetimeMs,apiKeyScope,apiKeyLabelSchema,apiKeyIdSchema,apiKeyTokenSchema,apiKeyCreateSchema,apiKeyRevokeSchema,apiKeyMetadataSchema,apiKeyIssueSchema,apiKeyListSchema,apiKeyProfileSchema } from './api-keys';\nexport type { ApiKeyMetadata,ApiKeyIssue } from './api-keys';\n";
    case 'apps/api/src/app.ts':{
      const imported=replace(content,"import { adminRoute } from './features/admin/routes';","import { adminRoute } from './features/admin/routes';\nimport { apiKeysRoute,tokenProfileRoute } from './features/api-keys/routes';");
      const anchor="  app.all('/api/app/profile',context=>profileRoute(context.req.raw,context.env));";
      return replace(imported,anchor,anchor+"\n  app.all('/api/app/api-keys',context=>apiKeysRoute(context.req.raw,context.env));\n  app.all('/api/app/api-keys/create',context=>apiKeysRoute(context.req.raw,context.env));\n  app.all('/api/app/api-keys/revoke',context=>apiKeysRoute(context.req.raw,context.env));\n  app.all('/api/token/profile',context=>tokenProfileRoute(context.req.raw,context.env));");
    }
    case 'apps/api/src/observability/request.ts':
      return replace(content,"  '/api/app/admin/access':'admin',","  '/api/app/admin/access':'admin',\n  '/api/app/api-keys':'api-keys',\n  '/api/app/api-keys/create':'api-keys',\n  '/api/app/api-keys/revoke':'api-keys',\n  '/api/token/profile':'api-keys',");
    case 'apps/web/src/features/auth/api.ts':{
      const imported=replace(content,"import type { z } from 'zod';","import { apiKeyCreateSchema,apiKeyRevokeSchema,apiKeyIssueSchema,apiKeyListSchema,apiKeyMetadataSchema } from '@full-saas/contracts';\nimport type { z } from 'zod';");
      const anchor="export const signOut=()=>request('/api/auth/sign-out',authLogoutResponseSchema,{});";
      return replace(imported,anchor,anchor+"\nexport const listApiKeys=()=>request('/api/app/api-keys',apiKeyListSchema);\nexport const createApiKey=(input:{label:string})=>request('/api/app/api-keys/create',apiKeyIssueSchema,apiKeyCreateSchema.parse(input));\nexport const revokeApiKey=(input:{id:string})=>request('/api/app/api-keys/revoke',apiKeyMetadataSchema,apiKeyRevokeSchema.parse(input));");
    }
    case 'apps/web/src/features/workspace/location.ts':{
      const types=replace(content,"'notFound';","'apiKeys'|'notFound';");
      const routes=replace(types,"'/app/admin':'admin'","'/app/admin':'admin','/app/api-keys':'apiKeys'");
      return replace(routes,"  {path:'/app',route:'dashboard',label:'dashboard'},","  {path:'/app',route:'dashboard',label:'dashboard'},\n  {path:'/app/api-keys',route:'apiKeys',label:'apiKeys'},");
    }
    case 'apps/web/src/app/App.tsx':{
      const imported=replace(content,"import { AdminPanel } from '../features/admin/AdminPanel';","import { AdminPanel } from '../features/admin/AdminPanel';\nimport { ApiKeysPanel } from '../features/api-keys/ApiKeysPanel';");
      return replace(imported,"    case 'notFound':","    case 'apiKeys':return <ApiKeysPanel copy={copy} locale={preferences.locale} onDenied={refresh}/>;\n    case 'notFound':");
    }
    case 'apps/web/src/features/preferences/messages.ts':{
      const en="  administration:'Users',",uk="  administration:'Користувачі',";
      return replace(replace(content,en,"  apiKeys:'API keys',keyHint:'Read-only own profile keys, expire after 30 days. Up to 5 active and 20 retained keys.',keyLabel:'Key label',keyLabelInvalid:'Enter a short key label.',createKey:'Create API key',keyCreated:'API key created',keyOnce:'This token is displayed once. Keep it private; it cannot be recovered.',keyToken:'API token',copyKey:'Copy token',dismissKey:'Dismiss token',keyCopied:'Token copied.',keyFailure:'Key operation failed. Check the limit and try again.',keyHistoryFull:'API key history limit reached.',noKeys:'No API keys yet.',keyRevoked:'Revoked',keyExpired:'Expired',keyInvalidated:'Invalidated',keyExpires:'Expires',revokeKey:'Revoke',revokeKeyTitle:'Revoke this API key?',revokeKeyDetail:'The key will stop working immediately; this cannot be undone.',\n"+en),uk,"  apiKeys:'API-ключі',keyHint:'Ключі лише для читання власного профілю, діють 30 днів. До 5 активних і 20 збережених ключів.',keyLabel:'Назва ключа',keyLabelInvalid:'Введіть коротку назву.',createKey:'Створити API-ключ',keyCreated:'API-ключ створено',keyOnce:'Токен показано лише раз. Зберігайте його безпечно; відновити неможливо.',keyToken:'API-токен',copyKey:'Скопіювати токен',dismissKey:'Приховати токен',keyCopied:'Токен скопійовано.',keyFailure:'Не вдалося виконати операцію. Перевірте ліміти.',keyHistoryFull:'Ліміт історії ключів вичерпано.',noKeys:'API-ключів поки немає.',keyRevoked:'Відкликано',keyExpired:'Прострочено',keyInvalidated:'Недійсний',keyExpires:'Діє до',revokeKey:'Відкликати',revokeKeyTitle:'Відкликати цей API-ключ?',revokeKeyDetail:'Ключ одразу припинить працювати; скасувати це неможливо.',\n"+uk);
    }
    case 'tests/auth-local.test.ts':{
      let result=replace(content,"import { authAdminResponseSchema,","import { proveOwnKeys,proveKeyIsolation,captureKeySessions,proveRevokedKeys,proveKeyRevision } from './api-key-fixtures';\nimport { authAdminResponseSchema,");
      result=migration(migration(result,'db'),'upgrade');
      const upgradeEnd="    await expect(upgrade.prepare(\"UPDATE app_account_access SET role='member',revision=revision+1,last_operation_id='synthetic-invalid',last_actor_user_id='existing-member' WHERE user_id='existing-admin'\").run()).rejects.toThrow();";
      result=replace(result,upgradeEnd+"\n  });",upgradeEnd+"\n    await proveKeyRevision(upgrade);\n  },20_000);");
      const summary="    const summary=await app.request(workspace(),{headers:{Cookie:sessionCookie}},env());";
      result=replace(result,summary,summary+"\n    await proveOwnKeys(app,env,sessionCookie,origin);");
      // Selected modules exercise numerous real D1 transactions in this
      // existing scenario. Keep every assertion; scope the time budget here.
      const end="    expect((await app.request(workspace(),{headers:{Cookie:sessionCookie}},env())).status).toBe(401);\n    expect((await db.prepare('SELECT count(*) AS n FROM session').first())?.n).toBe(0);\n  });";
      result=replace(result,end,end.replace('  });','  },20_000);'));

      const target="    const winningInput=updates[0].ok?update:rival;";
      result=replace(result,target,target+"\n    const issuedKeys=await proveKeyIsolation(app,env,admin,member,origin);");
      const beforeDecision="    const decisions=await Promise.all([change(admin.cookie,suspend),change(member.cookie,competing)]);";
      result=replace(result,beforeDecision,"    const keySessions=await captureKeySessions(db,[admin,member]);\n"+beforeDecision);
      const revoked="    expect((await list(loser.cookie)).status).toBe(401);";
      return replace(result,revoked,revoked+"\n    await proveRevokedKeys(app,env,origin,db,loser.user,keySessions,issuedKeys);");
    }
    case 'tests/auth-ui.spec.ts':{
      const anchor="await expect(page.getByText('Synthetic Browser',{exact:true})).toBeVisible();";
      return replace(content,anchor,anchor+`
  await page.goto('/app/api-keys');
  await expect(page.getByRole('heading',{name:'API keys'})).toBeVisible();
  await page.getByLabel('Key label').fill('Browser integration');
  await page.getByRole('button',{name:'Create API key'}).click();
  await expect(page.getByLabel('API token')).toBeVisible();
  const syntheticBearer=await page.getByLabel('API token').inputValue();
  expect(syntheticBearer.startsWith('fsak_')).toBe(true);
  expect((await page.request.get('/api/token/profile',{headers:{Authorization:'Bearer '+syntheticBearer}})).status()).toBe(200);
  await page.getByRole('button',{name:'Dismiss token'}).click();
  await expect(page.getByLabel('API token')).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('API token')).toHaveCount(0);
  await page.getByRole('button',{name:'Revoke Browser integration'}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Revoke',exact:true}).click();
  await expect(page.getByText('profile:read · Revoked')).toBeVisible();
  expect((await page.request.get('/api/token/profile',{headers:{Authorization:'Bearer '+syntheticBearer}})).status()).toBe(401);
  await page.goto('/app');
  await expect(page.getByRole('heading',{name:'Your workspace'})).toBeVisible();`);
    }
    case 'scripts/local-restore-proof.mjs':{
      let result=replace(content,"  last_operation_id='fixture-suspension',last_actor_user_id='fixture-admin' WHERE user_id='fixture-member';","  last_operation_id='fixture-suspension',last_actor_user_id='fixture-admin' WHERE user_id='fixture-member';\nINSERT INTO app_api_key(key_id,owner_user_id,key_digest,label,scope,credential_revision,created_at,expires_at) SELECT '00000000-0000-4000-8000-000000000009',id,lower(hex(zeroblob(32))),'synthetic-key','profile:read',credential_revision,1735689600000,1738281600000 FROM \"user\" WHERE id='fixture-admin';\nUPDATE app_api_key SET revoked_at=1738281600000 WHERE key_id='00000000-0000-4000-8000-000000000009';");
      result=replace(result,'  (SELECT count(*) FROM app_access_audit) AS audit,','  (SELECT count(*) FROM app_access_audit) AS audit,\n  (SELECT count(*) FROM app_api_key) AS apiKeys,\n  (SELECT length(key_digest) FROM app_api_key WHERE key_id=\'00000000-0000-4000-8000-000000000009\') AS digestLength,\n  (SELECT revoked_at FROM app_api_key WHERE key_id=\'00000000-0000-4000-8000-000000000009\') AS apiKeyRevokedAt,');
      result=replace(result,'row.audit!==2','row.audit!==2||row.apiKeys!==1||row.digestLength!==64||row.apiKeyRevokedAt!==1738281600000');
      const anchor="    denied(target,\"UPDATE app_access_audit SET next_state='active' WHERE operation_id='fixture-suspension'\",'access audit immutable');";
      return replace(result,anchor,anchor+"\n    denied(target,\"UPDATE app_api_key SET label='changed' WHERE key_id='00000000-0000-4000-8000-000000000009'\",'API key metadata immutable');");
    }
    default:return content;
  }
}
