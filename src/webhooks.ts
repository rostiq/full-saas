function replace(content:string,before:string,after:string):string{
  const first=content.indexOf(before);
  if(first<0||content.indexOf(before,first+before.length)>=0)throw Error('Webhook integration anchor missing or ambiguous.');
  return content.slice(0,first)+after+content.slice(first+before.length);
}
function migration(content:string,target:'db'|'upgrade'){
  const indent=target==='db'?'  ':'    ';
  const base=target==='db'?'await migrate(db,migrations);':'await migrate(upgrade,migrations.slice(-1));';
  const candidates=['0010_usage_analytics.sql','0009_api_keys.sql','0008_private_storage.sql','0007_notification_reads.sql'].map(file=>"await migrate("+target+",['"+file+"']);").concat(base);
  const anchor=candidates.find(candidate=>content.includes(indent+candidate));
  if(!anchor)throw Error('Webhook migration anchor missing.');
  return replace(content,indent+anchor,indent+anchor+"\n"+indent+"await migrate("+target+",['0011_webhook_receipts.sql']);");
}
export function webhooksManifest(file:string,content:string):string{
  switch(file){
    case 'packages/contracts/src/index.ts':
      return content+"\nexport { webhookMaxReceipts,webhookPageSize,webhookClockSkewMs,webhookStatusSchema,webhookEventSchema,webhookReceiptSchema,webhookReceiptPageSchema } from './webhooks';\nexport type { WebhookEvent,WebhookReceipt } from './webhooks';\n";
    case 'apps/api/src/app.ts':{
      const imported=replace(content,"import { adminRoute } from './features/admin/routes';","import { adminRoute } from './features/admin/routes';\nimport { receiveWebhook,webhookAdminRoute,type WebhookBindings } from './features/webhooks/routes';");
      const binding=replace(imported,"import type { AuthBindings } from './features/auth/config';\ntype Bindings = AuthBindings;","type Bindings = WebhookBindings;");
      const anchor="  app.all('/api/auth/*', context=>handleLocalAuth(context.req.raw,context.env));";
      return replace(binding,anchor,anchor+"\n  app.all('/api/webhooks/receive',context=>receiveWebhook(context.req.raw,context.env));\n  app.all('/api/app/admin/webhooks',context=>webhookAdminRoute(context.req.raw,context.env));");
    }
    case 'apps/api/src/observability/request.ts':
      return replace(content,"  '/api/app/admin/access':'admin',","  '/api/app/admin/access':'admin',\n  '/api/webhooks/receive':'webhooks',\n  '/api/app/admin/webhooks':'webhooks',");
    case 'apps/web/src/features/auth/api.ts':{
      const imported=replace(content,"import type { z } from 'zod';","import { webhookReceiptPageSchema } from '@full-saas/contracts';\nimport type { z } from 'zod';");
      const anchor="export const signOut=()=>request('/api/auth/sign-out',authLogoutResponseSchema,{});";
      return replace(imported,anchor,anchor+"\nexport const readWebhookReceipts=()=>request('/api/app/admin/webhooks',webhookReceiptPageSchema);");
    }
    case 'apps/web/src/features/workspace/location.ts':{
      const types=replace(content,"'notFound';","'webhooks'|'notFound';");
      const routes=replace(types,"'/app/admin':'admin'","'/app/admin':'admin','/app/webhooks':'webhooks'");
      return replace(routes,"  {path:'/app/admin',route:'admin',label:'administration'},","  {path:'/app/admin',route:'admin',label:'administration'},\n  {path:'/app/webhooks',route:'webhooks',label:'webhooks'},");
    }
    case 'apps/web/src/features/workspace/WorkspaceShell.tsx':{
      const more="(item.route!=='admin'&&item.route!=='analytics')||canAdmin";
      return content.includes(more)?replace(content,more,"(item.route!=='admin'&&item.route!=='analytics'&&item.route!=='webhooks')||canAdmin"):
        replace(content,"item.route!=='admin'||canAdmin","(item.route!=='admin'&&item.route!=='webhooks')||canAdmin");
    }
    case 'apps/web/src/app/App.tsx':{
      const imported=replace(content,"import { AdminPanel } from '../features/admin/AdminPanel';","import { AdminPanel } from '../features/admin/AdminPanel';\nimport { WebhooksPanel } from '../features/webhooks/WebhooksPanel';");
      return replace(imported,"    case 'notFound':","    case 'webhooks':return state.canAdmin?<WebhooksPanel copy={copy} locale={preferences.locale}/>:<ProblemState code={403} title={copy.accessDenied}/>;\n    case 'notFound':");
    }
    case 'apps/web/src/features/preferences/messages.ts':{
      const en="  administration:'Users',",uk="  administration:'Користувачі',";
      return replace(replace(content,en,"  webhooks:'Webhook receipts',webhookHint:'Recent verified incoming integration status receipts. Configure a dedicated local signing secret to accept deliveries.',webhookEmpty:'No verified webhook deliveries.',webhookEvent:'Event ID',webhookStatus:'Reported status',webhookReceived:'Received',webhookHealthy:'Healthy',webhookDegraded:'Degraded',webhookDown:'Down',\n"+en),uk,"  webhooks:'Вхідні вебхуки',webhookHint:'Останні підтверджені повідомлення про стан інтеграції. Для приймання потрібен окремий локальний секрет підпису.',webhookEmpty:'Підтверджених повідомлень немає.',webhookEvent:'Ідентифікатор події',webhookStatus:'Отриманий стан',webhookReceived:'Отримано',webhookHealthy:'Справний',webhookDegraded:'Обмежений',webhookDown:'Недоступний',\n"+uk);
    }
    case 'tests/auth-local.test.ts':{
      const imported=replace(content,"import { authAdminResponseSchema,","import { proveWebhookDelivery,proveWebhookAdmin,proveWebhookCapacity } from './webhook-fixtures';\nimport { authAdminResponseSchema,");
      let result=migration(migration(imported,'db'),'upgrade');
      const suite="describe('guarded local identity API using actual generated D1 migrations',()=>{";
      result=replace(result,suite,suite+"\n  it('verifies real signed webhook deliveries, idempotent concurrency and failures',async()=>{\n    await proveWebhookDelivery(app,env,origin);\n  },20_000);");
      const anchor="    await expect(upgrade.prepare(\"UPDATE app_account_access SET role='member',revision=revision+1,last_operation_id='synthetic-invalid',last_actor_user_id='existing-member' WHERE user_id='existing-admin'\").run()).rejects.toThrow();";
      result=replace(result,anchor,anchor+"\n    await proveWebhookCapacity(upgrade);");
      const member="    const member=identities.find(identity=>identity.user.id!==grant?.user_id)!;";
      result=replace(result,member,member+"\n    await proveWebhookAdmin(app,env,origin,admin.cookie,member.cookie);");
      const revoked="    expect((await list(loser.cookie)).status).toBe(401);";
      return replace(result,revoked,revoked+"\n    expect((await app.request(origin+'/api/app/admin/webhooks',{headers:{Cookie:loser.cookie}},env())).status).toBe(401);");
    }
    case 'tests/auth-ui.spec.ts':{
      const anchor="    await expect(member).toHaveURL(/\\/app$/);";
      return replace(content,anchor,anchor+`
    expect((await member.request.get('/api/app/admin/webhooks')).status()).toBe(403);
    await member.goto('/app/webhooks');
    await expect(member.getByText('Administrator access is required.')).toBeVisible();
    await page.goto('/app/webhooks');
    await expect(page.getByRole('heading',{name:'Webhook receipts'})).toBeVisible();
    await expect(page.getByText('No verified webhook deliveries.')).toBeVisible();
    localQuery("INSERT INTO app_webhook_receipt(event_id,payload_digest,event_type,status,received_at) VALUES('00000000-0000-4000-8000-000000000011',lower(hex(zeroblob(32))),'integration.status','healthy',1735689600000)");
    await page.reload();
    await expect(page.getByRole('table',{name:'Webhook receipts'})).toBeVisible();
    await expect(page.getByRole('cell',{name:'Healthy'})).toBeVisible();
    await page.goto('/app/admin');`);
    }
    case 'scripts/local-restore-proof.mjs':{
      const anchor="  last_operation_id='fixture-suspension',last_actor_user_id='fixture-admin' WHERE user_id='fixture-member';";
      let result=replace(content,anchor,anchor+"\nINSERT INTO app_webhook_receipt(event_id,payload_digest,event_type,status,received_at) VALUES('00000000-0000-4000-8000-000000000011',lower(hex(zeroblob(32))),'integration.status','healthy',1735689600000);");
      result=replace(result,'  (SELECT count(*) FROM app_access_audit) AS audit,','  (SELECT count(*) FROM app_access_audit) AS audit,\n  (SELECT count(*) FROM app_webhook_receipt) AS webhookReceipts,\n  (SELECT status FROM app_webhook_receipt LIMIT 1) AS webhookStatus,\n  (SELECT length(payload_digest) FROM app_webhook_receipt LIMIT 1) AS webhookDigestLength,\n  (SELECT received_at FROM app_webhook_receipt LIMIT 1) AS webhookReceivedAt,');
      result=replace(result,'row.audit!==2',"row.audit!==2||row.webhookReceipts!==1||row.webhookStatus!=='healthy'||row.webhookDigestLength!==64||row.webhookReceivedAt!==1735689600000");
      const denied="    denied(target,\"UPDATE app_access_audit SET next_state='active' WHERE operation_id='fixture-suspension'\",'access audit immutable');";
      return replace(result,denied,denied+"\n    denied(target,\"UPDATE app_webhook_receipt SET status='down' WHERE event_id='00000000-0000-4000-8000-000000000011'\",'immutable webhook receipt');");
    }
    default:return content;
  }
}
