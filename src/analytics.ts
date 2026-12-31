function replace(content:string,before:string,after:string):string{
  const first=content.indexOf(before);
  if(first<0||content.indexOf(before,first+before.length)>=0)throw Error('Analytics integration anchor missing or ambiguous.');
  return content.slice(0,first)+after+content.slice(first+before.length);
}
function migration(content:string,target:'db'|'upgrade'){
  const indent=target==='db'?'  ':'    ';
  const base=target==='db'?'await migrate(db,migrations);':'await migrate(upgrade,migrations.slice(-1));';
  const candidates=['0009_api_keys.sql','0008_private_storage.sql','0007_notification_reads.sql'].map(name=>"await migrate("+target+",['"+name+"']);").concat(base);
  const anchor=candidates.find(candidate=>content.includes(indent+candidate));
  if(!anchor)throw Error('Analytics migration anchor missing.');
  return replace(content,indent+anchor,indent+anchor+"\n"+indent+"await migrate("+target+",['0010_usage_analytics.sql']);");
}
export function analyticsManifest(file:string,content:string):string{
  switch(file){
    case 'packages/contracts/src/index.ts':
      return content+"\nexport { analyticsWindowDays,analyticsMaxCount,analyticsDayMs,analyticsMetrics,analyticsDaySchema,analyticsSummarySchema } from './analytics';\nexport type { AnalyticsMetric,AnalyticsSummary } from './analytics';\n";
    case 'apps/api/src/features/admin/store.ts':
      return replace(replace(content,'const actorQuery=','export const actorQuery='),'const actorArgs=','export const actorArgs=');
    case 'apps/api/src/app.ts':{
      const imported=replace(content,"import { adminRoute } from './features/admin/routes';","import { adminRoute } from './features/admin/routes';\nimport { analyticsRoute,trackSuccess } from './features/analytics/routes';");
      const summary=replace(imported,"context=>workspaceSummary(context.req.raw,context.env)","context=>trackSuccess(workspaceSummary(context.req.raw,context.env),context.env,'workspaceReads')");
      const profile="  app.all('/api/app/profile',context=>profileRoute(context.req.raw,context.env));";
      return replace(summary,profile,"  app.all('/api/app/profile',context=>trackSuccess(profileRoute(context.req.raw,context.env),context.env,context.req.method==='GET'?'profileReads':'profileUpdates'));\n  app.all('/api/app/admin/analytics',context=>analyticsRoute(context.req.raw,context.env));");
    }
    case 'apps/api/src/observability/request.ts':
      return replace(content,"  '/api/app/admin/access':'admin',","  '/api/app/admin/access':'admin',\n  '/api/app/admin/analytics':'analytics',");
    case 'apps/web/src/features/auth/api.ts':{
      const imported=replace(content,"import type { z } from 'zod';","import { analyticsSummarySchema } from '@full-saas/contracts';\nimport type { z } from 'zod';");
      const anchor="export const signOut=()=>request('/api/auth/sign-out',authLogoutResponseSchema,{});";
      return replace(imported,anchor,anchor+"\nexport const readAnalytics=()=>request('/api/app/admin/analytics',analyticsSummarySchema);");
    }
    case 'apps/web/src/features/workspace/location.ts':{
      const types=replace(content,"'notFound';","'analytics'|'notFound';");
      const routes=replace(types,"'/app/admin':'admin'","'/app/admin':'admin','/app/analytics':'analytics'");
      return replace(routes,"  {path:'/app/admin',route:'admin',label:'administration'},","  {path:'/app/admin',route:'admin',label:'administration'},\n  {path:'/app/analytics',route:'analytics',label:'analytics'},");
    }
    case 'apps/web/src/features/workspace/WorkspaceShell.tsx':
      return replace(content,"item.route!=='admin'||canAdmin","(item.route!=='admin'&&item.route!=='analytics')||canAdmin");
    case 'apps/web/src/app/App.tsx':{
      const imported=replace(content,"import { AdminPanel } from '../features/admin/AdminPanel';","import { AdminPanel } from '../features/admin/AdminPanel';\nimport { AnalyticsPanel } from '../features/analytics/AnalyticsPanel';");
      return replace(imported,"    case 'notFound':","    case 'analytics':return state.canAdmin?<AnalyticsPanel copy={copy} locale={preferences.locale}/>:<ProblemState code={403} title={copy.accessDenied}/>;\n    case 'notFound':");
    }
    case 'apps/web/src/features/preferences/messages.ts':{
      const en="  administration:'Users',",uk="  administration:'Користувачі',";
      return replace(replace(content,en,"  analytics:'Usage analytics',analyticsHint:'Successful workspace and profile requests over the last 30 UTC days. Not unique users; no personal identifiers are collected.',analyticsEmpty:'No recorded activity.',analyticsDay:'Date (UTC)',analyticsWorkspace:'Workspace reads',analyticsProfileReads:'Profile reads',analyticsProfileUpdates:'Profile updates',\n"+en),uk,"  analytics:'Аналітика використання',analyticsHint:'Успішні запити робочого простору й профілю за останні 30 днів UTC. Не унікальні користувачі; особисті ідентифікатори не збираються.',analyticsEmpty:'Записаної активності немає.',analyticsDay:'Дата (UTC)',analyticsWorkspace:'Перегляди простору',analyticsProfileReads:'Перегляди профілю',analyticsProfileUpdates:'Оновлення профілю',\n"+uk);
    }
    case 'tests/auth-local.test.ts':{
      const imported=replace(content,"import { authAdminResponseSchema,","import { proveAnalytics,proveAnalyticsStorage } from './analytics-fixtures';\nimport { authAdminResponseSchema,");
      let result=migration(migration(imported,'db'),'upgrade');
      const anchor="    await expect(upgrade.prepare(\"UPDATE app_account_access SET role='member',revision=revision+1,last_operation_id='synthetic-invalid',last_actor_user_id='existing-member' WHERE user_id='existing-admin'\").run()).rejects.toThrow();";
      result=replace(result,anchor,anchor+"\n    await proveAnalyticsStorage(upgrade);");
      const member="    const member=identities.find(identity=>identity.user.id!==grant?.user_id)!;";
      result=replace(result,member,member+"\n    await proveAnalytics(app,env,origin,admin.cookie,member.cookie);");
      const revoked="    expect((await list(loser.cookie)).status).toBe(401);";
      result=replace(result,revoked,revoked+"\n    expect((await app.request(origin+'/api/app/admin/analytics',{headers:{Cookie:loser.cookie}},env())).status).toBe(401);");
      // This scenario includes real native D1 requests from all selected modules.
      const end="    expect((await change(winner.cookie,{userId:winner.user.id,role:'member',state:'active',expectedRevision:last?.revision,operationId:randomUUID()})).status).toBe(403);\n  });";
      return replace(result,end,end.replace("  });","  },20_000);"));
    }
    case 'tests/auth-ui.spec.ts':{
      const anchor="    expect((await member.request.get('/api/app/admin/users')).status()).toBe(403);\n    await page.reload();";
      return replace(content,anchor,anchor.replace("\n    await page.reload();","")+`
    expect((await member.request.get('/api/app/admin/analytics')).status()).toBe(403);
    await member.goto('/app/analytics');
    await expect(member.getByText('Administrator access is required.')).toBeVisible();
    await page.goto('/app/analytics');
    await expect(page.getByRole('heading',{name:'Usage analytics'})).toBeVisible();
    await expect(page.getByRole('table',{name:'Usage analytics'})).toBeVisible();
    expect((await page.request.get('/api/app/admin/analytics')).status()).toBe(200);
    await page.goto('/app/admin');
    await page.reload();`);
    }
    case 'scripts/local-restore-proof.mjs':{
      const anchor="  last_operation_id='fixture-suspension',last_actor_user_id='fixture-admin' WHERE user_id='fixture-member';";
      let result=replace(content,anchor,anchor+"\nINSERT INTO app_usage_daily(day,workspace_reads,profile_reads,profile_updates) VALUES(20819,5,3,1);");
      result=replace(result,'  (SELECT count(*) FROM app_access_audit) AS audit,','  (SELECT count(*) FROM app_access_audit) AS audit,\n  (SELECT workspace_reads FROM app_usage_daily WHERE day=20819) AS workspaceReads,\n  (SELECT profile_reads FROM app_usage_daily WHERE day=20819) AS profileReads,\n  (SELECT profile_updates FROM app_usage_daily WHERE day=20819) AS profileUpdates,');
      return replace(result,'row.audit!==2','row.audit!==2||row.workspaceReads!==5||row.profileReads!==3||row.profileUpdates!==1');
    }
    default:return content;
  }
}
