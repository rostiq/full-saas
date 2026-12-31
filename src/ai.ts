function replace(content:string,before:string,after:string){
  const first=content.indexOf(before);
  if(first<0||content.indexOf(before,first+before.length)>=0)throw Error('AI integration anchor missing or ambiguous.');
  return content.slice(0,first)+after+content.slice(first+before.length);
}
function migration(content:string,target:'db'|'upgrade'){
  const indent=target==='db'?'  ':'    ';
  const names=['0018_test_billing.sql','0017_email_delivery.sql','0016_two_factor.sql','0015_admin_approval.sql','0014_team_invites.sql','0013_tenant_isolation.sql','0012_google_identity.sql','0011_webhook_receipts.sql','0010_usage_analytics.sql','0009_api_keys.sql','0008_private_storage.sql','0007_notification_reads.sql'];
  const anchors=names.map(name=>"await migrate("+target+",['"+name+"']);").concat(target==='db'?'await migrate(db,migrations);':'await migrate(upgrade,migrations.slice(-1));');
  const last=anchors.find(anchor=>content.includes(indent+anchor));
  if(!last)throw Error('AI migration anchor missing.');
  return replace(content,indent+last,indent+last+"\n"+indent+"await migrate("+target+",['0019_local_ai.sql']);");
}
export function aiManifest(file:string,content:string):string{
  switch(file){
    case 'packages/contracts/src/index.ts':
      return content+"\nexport { aiLimits,aiPromptSchema,aiStatusSchema,aiAnswerSchema } from './ai';\nexport type { AiStatus,AiAnswer } from './ai';\n";
    case 'apps/api/src/app.ts':{
      let result="import { aiRoute } from './features/ai/routes';\nimport type { AiBindings } from './features/ai/config';\n"+content;
      const binding=result.match(/^type Bindings = [^;]+;/m)?.[0];if(!binding)throw Error('AI app bindings anchor missing.');
      result=replace(result,binding,binding.slice(0,-1)+' & AiBindings;');
      // Reuse the same injectable transport across independently selected
      // HTTP integrations; the default remains the platform fetch.
      result=result.includes('billingTransport:typeof fetch=fetch')?result.replaceAll('billingTransport','integrationTransport'):
        replace(result,'failureSink?:FailureSink) {','failureSink?:FailureSink,integrationTransport:typeof fetch=fetch) {');
      const anchor="  app.doc('/api/openapi.json',";
      return replace(result,anchor,"  app.all('/api/app/ai',context=>aiRoute(context.req.raw,context.env,integrationTransport));\n"+anchor);
    }
    case 'apps/api/src/observability/request.ts':
      return replace(content,"  '/api/app/admin/access':'admin',","  '/api/app/admin/access':'admin',\n  '/api/app/ai':'ai',");
    case 'apps/web/src/features/auth/api.ts':{
      const imported="import { aiStatusSchema,aiPromptSchema,aiAnswerSchema } from '@full-saas/contracts';\n"+content;
      const anchor="export const signOut=()=>request('/api/auth/sign-out',authLogoutResponseSchema,{});";
      return replace(imported,anchor,anchor+"\nexport const readAiStatus=()=>request('/api/app/ai',aiStatusSchema);\nexport function submitAiPrompt(prompt:string){const parsed=aiPromptSchema.safeParse({prompt});return parsed.success?request('/api/app/ai',aiAnswerSchema,parsed.data):Promise.resolve({ok:false,reason:'invalid'} as const)}");
    }
    case 'apps/web/src/features/workspace/location.ts':{
      const types=replace(content,"'notFound';","'ai'|'notFound';");
      const routes=replace(types,"'/app/admin':'admin'","'/app/admin':'admin','/app/ai':'ai'");
      return replace(routes,"  {path:'/app',route:'dashboard',label:'dashboard'},","  {path:'/app',route:'dashboard',label:'dashboard'},\n  {path:'/app/ai',route:'ai',label:'ai'},");
    }
    case 'apps/web/src/app/App.tsx':{
      const imported="import { AiPanel } from '../features/ai/AiPanel';\n"+content;
      return replace(imported,"    case 'notFound':","    case 'ai':return <AiPanel copy={copy} onDenied={refresh}/>;\n    case 'notFound':");
    }
    case 'apps/web/src/features/preferences/messages.ts':{
      const en="  administration:'Users',",uk="  administration:'Користувачі',";
      return replace(replace(content,en,"  ai:'Local AI',aiPrivacy:'Only the text you submit goes to the configured local model. No workspace data, history or tools are sent automatically.',aiDisabled:'Local AI is not configured.',aiModel:'Configured local model',aiRemaining:'Requests remaining today',aiBusy:'Local inference is busy or cooling down. Refresh shortly.',aiPrompt:'Your prompt',aiPromptHint:'Send only text you intend to share with your local model. Maximum 1024 characters.',aiGenerate:'Generate locally',aiFailure:'Local model unavailable or quota reached. Check configuration and retry later.',aiAnswer:'Model answer',aiTokenUsage:'Input / output tokens',\n"+en),uk,"  ai:'Локальний ШІ',aiPrivacy:'До налаштованої локальної моделі надходить лише введений текст. Дані робочого простору, історія й інструменти не передаються автоматично.',aiDisabled:'Локальний ШІ не налаштовано.',aiModel:'Налаштована локальна модель',aiRemaining:'Залишок запитів сьогодні',aiBusy:'Локальна модель зайнята або охолоджується. Оновіть статус пізніше.',aiPrompt:'Ваш запит',aiPromptHint:'Надсилайте лише текст, який готові передати локальній моделі. Максимум 1024 символи.',aiGenerate:'Згенерувати локально',aiFailure:'Модель недоступна або вичерпано ліміт. Перевірте конфігурацію й повторіть пізніше.',aiAnswer:'Відповідь моделі',aiTokenUsage:'Токени вводу / виводу',\n"+uk);
    }
    case 'tests/auth-local.test.ts':
      return migration(migration(content,'db'),'upgrade');
    case 'tests/auth-ui.spec.ts':{
      const anchor="  await page.goto('/app/settings/security');";
      return replace(content,anchor,`  await page.goto('/app/ai');
  await expect(page.getByRole('heading',{name:'Local AI'})).toBeVisible();
  await expect(page.getByText('Local AI is not configured.')).toBeVisible();
  await expect(page.getByRole('button',{name:'Generate locally'})).toHaveCount(0);
  expect((await page.request.get('/api/app/ai')).status()).toBe(200);
  const aiAxe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(aiAxe.violations).toEqual([]);
`+anchor);
    }
    case 'scripts/local-restore-proof.mjs':{
      const end="\n`;\nconst snapshotQuery=";
      const seed=`\nINSERT INTO app_ai_run(run_id,user_id,created_at,lease_until,state)
  VALUES('00000000-0000-4000-8000-000000000031','fixture-admin',1735689600000,1735689720000,'reserved');
UPDATE app_ai_run SET state='succeeded',finished_at=1735689601000,prompt_tokens=12,output_tokens=24 WHERE run_id='00000000-0000-4000-8000-000000000031';`;
      let result=replace(content,end,seed+end);
      result=replace(result,'  (SELECT count(*) FROM d1_migrations) AS migrations,','  (SELECT count(*) FROM d1_migrations) AS migrations,\n  (SELECT count(*) FROM app_ai_run WHERE state=\'succeeded\' AND prompt_tokens=12 AND output_tokens=24) AS aiReceipt,');
      result=replace(result,'row.sessions!==0','row.sessions!==0||row.aiReceipt!==1');
      const denied="    denied(target,\"UPDATE app_access_audit SET next_state='active' WHERE operation_id='fixture-suspension'\",'access audit immutable');";
      return replace(result,denied,denied+"\n    denied(target,\"UPDATE app_ai_run SET output_tokens=25 WHERE run_id='00000000-0000-4000-8000-000000000031'\",'inference receipt immutable');");
    }
    default:return content;
  }
}
