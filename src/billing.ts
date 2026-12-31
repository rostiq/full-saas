function replace(content:string,before:string,after:string){
  const first=content.indexOf(before);
  if(first<0||content.indexOf(before,first+before.length)>=0)throw Error('Billing integration anchor missing or ambiguous.');
  return content.slice(0,first)+after+content.slice(first+before.length);
}
function migration(content:string,target:'db'|'upgrade'){
  const indent=target==='db'?'  ':'    ';
  const names=['0017_email_delivery.sql','0016_two_factor.sql','0015_admin_approval.sql','0014_team_invites.sql','0013_tenant_isolation.sql','0012_google_identity.sql','0011_webhook_receipts.sql','0010_usage_analytics.sql','0009_api_keys.sql','0008_private_storage.sql','0007_notification_reads.sql'];
  const anchors=names.map(name=>"await migrate("+target+",['"+name+"']);").concat(target==='db'?'await migrate(db,migrations);':'await migrate(upgrade,migrations.slice(-1));');
  const last=anchors.find(anchor=>content.includes(indent+anchor));
  if(!last)throw Error('Billing migration anchor missing.');
  return replace(content,indent+last,indent+last+"\n"+indent+"await migrate("+target+",['0018_test_billing.sql']);");
}
export function billingManifest(file:string,content:string):string{
  switch(file){
    case 'packages/contracts/src/index.ts':
      return content+"\nexport { billingStatusSchema,billingCheckoutSchema,billingCheckoutUrlSchema } from './billing';\nexport type { BillingStatus } from './billing';\n";
    case 'apps/api/src/app.ts':{
      let result="import { billingRoute } from './features/billing/routes';\nimport type { BillingBindings } from './features/billing/config';\n"+content;
      const binding=result.includes('type Bindings = WebhookBindings;')?'WebhookBindings':'AuthBindings';
      result=replace(result,'type Bindings = '+binding+';','type Bindings = '+binding+' & BillingBindings;');
      result=replace(result,'failureSink?:FailureSink) {','failureSink?:FailureSink,billingTransport:typeof fetch=fetch) {');
      const anchor="  app.doc('/api/openapi.json',";
      return replace(result,anchor,"  app.all('/api/app/billing',context=>billingRoute(context.req.raw,context.env,billingTransport));\n  app.all('/api/billing/webhook',context=>billingRoute(context.req.raw,context.env,billingTransport));\n"+anchor);
    }
    case 'apps/api/src/observability/request.ts':
      return replace(content,"  '/api/app/admin/access':'admin',","  '/api/app/admin/access':'admin',\n  '/api/app/billing':'billing',\n  '/api/billing/webhook':'billing',");
    case 'apps/web/src/features/auth/api.ts':{
      const imported="import { billingStatusSchema,billingCheckoutSchema } from '@full-saas/contracts';\n"+content;
      const anchor="export const signOut=()=>request('/api/auth/sign-out',authLogoutResponseSchema,{});";
      return replace(imported,anchor,anchor+"\nexport const readBilling=()=>request('/api/app/billing',billingStatusSchema);\nexport const createBillingCheckout=()=>request('/api/app/billing',billingCheckoutSchema,{});");
    }
    case 'apps/web/src/features/workspace/location.ts':{
      const types=replace(content,"'notFound';","'billing'|'notFound';");
      const routes=replace(types,"'/app/admin':'admin'","'/app/admin':'admin','/app/billing':'billing'");
      return replace(routes,"  {path:'/app',route:'dashboard',label:'dashboard'},","  {path:'/app',route:'dashboard',label:'dashboard'},\n  {path:'/app/billing',route:'billing',label:'billing'},");
    }
    case 'apps/web/src/app/App.tsx':{
      const imported="import { BillingPanel } from '../features/billing/BillingPanel';\n"+content;
      return replace(imported,"    case 'notFound':","    case 'billing':return <BillingPanel copy={copy} onDenied={refresh}/>;\n    case 'notFound':");
    }
    case 'apps/web/src/features/preferences/messages.ts':{
      const en="  administration:'Users',",uk="  administration:'Користувачі',";
      return replace(replace(content,en,"  billing:'Billing',billingDisabled:'Stripe test billing is not configured.',billingNone:'No test subscription yet.',billingPending:'Checkout is waiting for verified subscription events.',billingActive:'Active test subscription.',billingInactive:'Subscription is not entitled.',billingConflict:'Conflicting events; entitlement is withheld.',billingCanceled:'Subscription canceled.',billingTestHint:'Sandbox only. No real payment is accepted by this module. Access is determined by verified subscription events, never the return page.',billingGranted:'Test entitlement granted.',billingNotGranted:'No test entitlement.',billingCheckout:'Open test checkout',billingFailure:'Billing operation unavailable. Retry after checking configuration.',\n"+en),uk,"  billing:'Оплата',billingDisabled:'Тестовий Stripe не налаштовано.',billingNone:'Тестової підписки ще немає.',billingPending:'Очікуємо перевірені події підписки.',billingActive:'Тестова підписка активна.',billingInactive:'Підписка не надає права доступу.',billingConflict:'Суперечливі події; право доступу заблоковано.',billingCanceled:'Підписку скасовано.',billingTestHint:'Лише тестовий режим. Реальні платежі модуль не приймає. Доступ визначають перевірені події підписки, а не сторінка повернення.',billingGranted:'Тестове право доступу надано.',billingNotGranted:'Тестове право доступу відсутнє.',billingCheckout:'Відкрити тестову оплату',billingFailure:'Операція недоступна. Перевірте конфігурацію та повторіть.',\n"+uk);
    }
    case 'tests/auth-local.test.ts':
      return migration(migration(content,'db'),'upgrade');
    case 'tests/auth-ui.spec.ts':{
      const anchor="  await page.goto('/app/settings/security');";
      return replace(content,anchor,`  await page.goto('/app/billing');
  await expect(page.getByRole('heading',{name:'Billing'})).toBeVisible();
  await expect(page.getByText('Stripe test billing is not configured.')).toBeVisible();
  await expect(page.getByRole('button',{name:'Open test checkout'})).toHaveCount(0);
  expect((await page.request.get('/api/app/billing')).status()).toBe(200);
  const billingAxe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(billingAxe.violations).toEqual([]);
`+anchor);
    }
    case 'scripts/local-restore-proof.mjs':{
      const end="\n`;\nconst snapshotQuery=";
      const seed=`\nINSERT INTO app_billing_checkout(operation_id,user_id,price_id,created_at,expires_at,state)
  VALUES('00000000-0000-4000-8000-000000000021','fixture-admin','price_fixture',1735689600,1735693200,'reserved');
UPDATE app_billing_checkout SET provider_session_id='cs_test_fixture',state='created' WHERE operation_id='00000000-0000-4000-8000-000000000021';
INSERT INTO app_billing_event(event_id,digest,kind,operation_id,user_id,provider_session_id,subscription_id,customer_id,valid_until,event_at,received_at)
  VALUES('evt_fixture_bind','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb','bind','00000000-0000-4000-8000-000000000021','fixture-admin','cs_test_fixture','sub_fixture','cus_fixture',0,1735689601,1735689601);
INSERT INTO app_billing_event(event_id,digest,kind,operation_id,user_id,subscription_id,customer_id,price_id,next_state,valid_until,event_at,received_at)
  VALUES('evt_fixture_active','cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc','subscription','00000000-0000-4000-8000-000000000021','fixture-admin','sub_fixture','cus_fixture','price_fixture','active',1735689900,1735689602,1735689602);`;
      let result=replace(content,end,seed+end);
      result=replace(result,'  (SELECT count(*) FROM d1_migrations) AS migrations,','  (SELECT count(*) FROM d1_migrations) AS migrations,\n  (SELECT count(*) FROM app_billing_event) AS billingEvents,\n  (SELECT state FROM app_billing_subscription WHERE subscription_id=\'sub_fixture\') AS billingState,');
      result=replace(result,'row.sessions!==0',"row.sessions!==0||row.billingEvents!==2||row.billingState!=='active'");
      const denied="    denied(target,\"UPDATE app_access_audit SET next_state='active' WHERE operation_id='fixture-suspension'\",'access audit immutable');";
      return replace(result,denied,denied+"\n    denied(target,\"UPDATE app_billing_event SET valid_until=valid_until+1 WHERE event_id='evt_fixture_active'\",'billing event immutable');");
    }
    default:return content;
  }
}
