function replace(content:string,before:string,after:string):string{
  const first=content.indexOf(before);
  if(first<0||content.indexOf(before,first+before.length)>=0)throw Error('Tenant integration anchor missing or ambiguous.');
  return content.slice(0,first)+after+content.slice(first+before.length);
}
function migration(content:string,target:'db'|'upgrade'){
  const indent=target==='db'?'  ':'    ';
  const base=target==='db'?'await migrate(db,migrations);':'await migrate(upgrade,migrations.slice(-1));';
  const candidates=['0012_google_identity.sql','0011_webhook_receipts.sql','0010_usage_analytics.sql','0009_api_keys.sql','0008_private_storage.sql','0007_notification_reads.sql'].map(file=>"await migrate("+target+",['"+file+"']);").concat(base);
  const anchor=candidates.find(candidate=>content.includes(indent+candidate));
  if(!anchor)throw Error('Tenant migration anchor missing.');
  return replace(content,indent+anchor,indent+anchor+"\n"+indent+"await migrate("+target+",['0013_tenant_isolation.sql']);");
}
export function multiTenantManifest(file:string,content:string):string{
  switch(file){
    case 'packages/contracts/src/index.ts':
      return content+"\nexport { tenantMaxOwned,tenantMaxMemberships,tenantMaxMembers,tenantMaxRetainedMembers,tenantMaxRecords,tenantIdSchema,tenantNameSchema,tenantRecordTextSchema,tenantRoleSchema,tenantSummarySchema,tenantDirectorySchema,tenantCreateSchema,tenantRecordSchema,tenantRecordsSchema,tenantRecordCreateSchema } from './tenants';\nexport type { TenantSummary,TenantRecord,TenantRecords } from './tenants';\n";
    case 'apps/api/src/app.ts':{
      const imported=replace(content,"import { adminRoute } from './features/admin/routes';","import { adminRoute } from './features/admin/routes';\nimport { tenantsRoute } from './features/tenants/routes';");
      const anchor="  app.all('/api/app/admin/users',context=>adminRoute(context.req.raw,context.env));";
      return replace(imported,anchor,anchor+"\n  app.all('/api/app/tenants',context=>tenantsRoute(context.req.raw,context.env));\n  app.all('/api/app/tenants/create',context=>tenantsRoute(context.req.raw,context.env));\n  app.all('/api/app/tenant/records',context=>tenantsRoute(context.req.raw,context.env));\n  app.all('/api/app/tenant/records/create',context=>tenantsRoute(context.req.raw,context.env));");
    }
    case 'apps/api/src/observability/request.ts':
      return replace(content,"  '/api/app/admin/access':'admin',","  '/api/app/admin/access':'admin',\n  '/api/app/tenants':'tenants',\n  '/api/app/tenants/create':'tenants',\n  '/api/app/tenant/records':'tenants',\n  '/api/app/tenant/records/create':'tenants',");
    case 'apps/web/src/features/auth/api.ts':{
      const imported=replace(content,"import type { z } from 'zod';","import { tenantDirectorySchema,tenantSummarySchema,tenantCreateSchema,tenantRecordSchema,tenantRecordsSchema,tenantRecordCreateSchema,tenantIdSchema } from '@full-saas/contracts';\nimport type { z } from 'zod';");
      const anchor="export const signOut=()=>request('/api/auth/sign-out',authLogoutResponseSchema,{});";
      return replace(imported,anchor,anchor+"\nexport const readTenants=()=>request('/api/app/tenants',tenantDirectorySchema);\nexport const createTenant=(input:{name:string})=>request('/api/app/tenants/create',tenantSummarySchema,tenantCreateSchema.parse(input));\nexport const readTenantRecords=(tenantId:string)=>request('/api/app/tenant/records?'+new URLSearchParams({tenantId:tenantIdSchema.parse(tenantId)}),tenantRecordsSchema);\nexport const createTenantRecord=(input:{tenantId:string;text:string})=>request('/api/app/tenant/records/create',tenantRecordSchema,tenantRecordCreateSchema.parse(input));");
    }
    case 'apps/web/src/features/workspace/location.ts':{
      const types=replace(content,"'notFound';","'tenants'|'notFound';");
      const routes=replace(types,"'/app/admin':'admin'","'/app/admin':'admin','/app/tenants':'tenants'");
      return replace(routes,"  {path:'/app',route:'dashboard',label:'dashboard'},","  {path:'/app',route:'dashboard',label:'dashboard'},\n  {path:'/app/tenants',route:'tenants',label:'tenants'},");
    }
    case 'apps/web/src/app/App.tsx':{
      const imported=replace(content,"import { AdminPanel } from '../features/admin/AdminPanel';","import { AdminPanel } from '../features/admin/AdminPanel';\nimport { TenantsPanel } from '../features/tenants/TenantsPanel';");
      return replace(imported,"    case 'notFound':","    case 'tenants':return <TenantsPanel copy={copy} locale={preferences.locale}/>;\n    case 'notFound':");
    }
    case 'apps/web/src/features/preferences/messages.ts':{
      const en="  administration:'Users',",uk="  administration:'Користувачі',";
      return replace(replace(content,en,"  tenants:'Workspaces',tenantHint:'Create and select a separate workspace. Only active members can access its notes.',tenantName:'Workspace name',tenantCreate:'Create workspace',tenantSelect:'Select workspace',tenantEmpty:'No workspaces yet.',tenantNote:'Note text',tenantAddNote:'Add note',tenantEmptyNotes:'No notes in this workspace.',tenantOwner:'Workspace owner',tenantMember:'Workspace member',tenantFailed:'Workspace operation could not be completed. Refresh before retrying.',\n"+en),uk,"  tenants:'Робочі простори',tenantHint:'Створіть і виберіть окремий робочий простір. Його нотатки доступні тільки активним учасникам.',tenantName:'Назва робочого простору',tenantCreate:'Створити робочий простір',tenantSelect:'Вибрати робочий простір',tenantEmpty:'Робочих просторів ще немає.',tenantNote:'Текст нотатки',tenantAddNote:'Додати нотатку',tenantEmptyNotes:'Нотаток у цьому просторі немає.',tenantOwner:'Власник простору',tenantMember:'Учасник простору',tenantFailed:'Не вдалося виконати операцію. Оновіть сторінку перед повторною спробою.',\n"+uk);
    }
    case 'tests/auth-local.test.ts':{
      const imported=replace(content,"import { authAdminResponseSchema,","import { proveTenants,proveTenantLimits } from './tenant-fixtures';\nimport { authAdminResponseSchema,");
      let result=migration(migration(imported,'db'),'upgrade');
      const anchor="    await expect(upgrade.prepare(\"UPDATE app_account_access SET role='member',revision=revision+1,last_operation_id='synthetic-invalid',last_actor_user_id='existing-member' WHERE user_id='existing-admin'\").run()).rejects.toThrow();";
      result=replace(result,anchor,anchor+"\n    await proveTenantLimits(upgrade);");
      const member="    const member=identities.find(identity=>identity.user.id!==grant?.user_id)!;";
      result=replace(result,member,member+"\n    await proveTenants(app,env,origin,admin,member);");
      const revoked="    expect((await list(loser.cookie)).status).toBe(401);";
      return replace(result,revoked,revoked+"\n    expect((await app.request(origin+'/api/app/tenants',{headers:{Cookie:loser.cookie}},env())).status).toBe(401);");
    }
    case 'tests/auth-ui.spec.ts':{
      const anchor="    await expect(member).toHaveURL(/\\/app$/);";
      return replace(content,anchor,anchor+`
    await page.goto('/app/tenants');
    await page.getByLabel('Workspace name').fill('Browser workspace A');
    await page.getByRole('button',{name:'Create workspace'}).click();
    await expect(page.getByRole('heading',{name:'Browser workspace A'})).toBeVisible();
    const workspaceId=await page.getByLabel('Select workspace').inputValue();
    await page.getByLabel('Note text').fill('Browser tenant note A');
    await page.getByRole('button',{name:'Add note'}).click();
    await expect(page.getByText('Browser tenant note A',{exact:true})).toBeVisible();
    await page.getByLabel('Workspace name').fill('Browser workspace A2');
    await page.getByRole('button',{name:'Create workspace'}).click();
    await expect(page.getByRole('heading',{name:'Browser workspace A2'})).toBeVisible();
    await expect(page.getByText('Browser tenant note A',{exact:true})).toHaveCount(0);
    await page.getByLabel('Select workspace').selectOption(workspaceId);
    await expect(page.getByText('Browser tenant note A',{exact:true})).toBeVisible();
    await member.goto('/app/tenants');
    await expect(member.getByText('No workspaces yet.')).toBeVisible();
    expect((await member.request.get('/api/app/tenant/records?tenantId='+workspaceId)).status()).toBe(404);
    await member.getByLabel('Workspace name').fill('Browser workspace B');
    await member.getByRole('button',{name:'Create workspace'}).click();
    await expect(member.getByRole('heading',{name:'Browser workspace B'})).toBeVisible();
    await expect(member.getByText('Browser tenant note A',{exact:true})).toHaveCount(0);
    await page.goto('/app/admin');`);
    }
    case 'scripts/local-restore-proof.mjs':{
      const anchor="  last_operation_id='fixture-suspension',last_actor_user_id='fixture-admin' WHERE user_id='fixture-member';";
      let result=replace(content,anchor,anchor+"\nINSERT INTO app_tenant(tenant_id,owner_user_id,name,created_at) VALUES('00000000-0000-4000-8000-000000000013','fixture-admin','Synthetic tenant',1735689600000);\nINSERT INTO app_tenant_record(record_id,tenant_id,created_by,text,created_at) VALUES('00000000-0000-4000-8000-000000000014','00000000-0000-4000-8000-000000000013','fixture-admin','Synthetic note',1735689600000);");
      result=replace(result,'  (SELECT count(*) FROM app_access_audit) AS audit,','  (SELECT count(*) FROM app_access_audit) AS audit,\n  (SELECT count(*) FROM app_tenant WHERE owner_user_id=\'fixture-admin\') AS tenantCount,\n  (SELECT count(*) FROM app_tenant_member WHERE user_id=\'fixture-admin\' AND role=\'owner\') AS tenantOwner,\n  (SELECT text FROM app_tenant_record LIMIT 1) AS tenantNote,');
      result=replace(result,'row.audit!==2',"row.audit!==2||row.tenantCount!==1||row.tenantOwner!==1||row.tenantNote!=='Synthetic note'");
      const denied="    denied(target,\"UPDATE app_access_audit SET next_state='active' WHERE operation_id='fixture-suspension'\",'access audit immutable');";
      return replace(result,denied,denied+"\n    denied(target,\"UPDATE app_tenant_record SET text='changed' WHERE record_id='00000000-0000-4000-8000-000000000014'\",'tenant record immutable');");
    }
    default:return content;
  }
}
