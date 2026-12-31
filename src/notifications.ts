// Apply only to a freshly rendered optional notification module.
function replace(content:string,before:string,after:string):string{
  const first=content.indexOf(before);
  if(first<0||content.indexOf(before,first+before.length)>=0)throw Error('Notification integration anchor missing or ambiguous.');
  return content.slice(0,first)+after+content.slice(first+before.length);
}
export function notificationsManifest(file:string,content:string):string{
  switch(file){
    case 'packages/contracts/src/index.ts':
      return content+"\nexport { notificationPageSize,notificationQuerySchema,notificationReadSchema,notificationSchema,notificationPageSchema,notificationReceiptSchema } from './notifications';\nexport type { Notification,NotificationPage } from './notifications';\n";
    case 'apps/api/src/app.ts':{
      const imported=replace(content,"import { adminRoute } from './features/admin/routes';","import { adminRoute } from './features/admin/routes';\nimport { notificationsRoute } from './features/notifications/routes';");
      const anchor="  app.all('/api/app/profile',context=>profileRoute(context.req.raw,context.env));";
      return replace(imported,anchor,anchor+"\n  app.all('/api/app/notifications/query',context=>notificationsRoute(context.req.raw,context.env));\n  app.all('/api/app/notifications/read',context=>notificationsRoute(context.req.raw,context.env));");
    }
    case 'apps/api/src/observability/request.ts':
      return replace(content,"  '/api/app/admin/access':'admin',","  '/api/app/admin/access':'admin',\n  '/api/app/notifications/query':'notifications',\n  '/api/app/notifications/read':'notifications',");
    case 'apps/web/src/features/auth/api.ts':{
      const imported=replace(content,"type AdminDirectoryQuery } from '@full-saas/contracts';","type AdminDirectoryQuery,notificationPageSchema,notificationQuerySchema,notificationReadSchema,notificationReceiptSchema } from '@full-saas/contracts';");
      const anchor="export const signOut=()=>request('/api/auth/sign-out',authLogoutResponseSchema,{});";
      return replace(imported,anchor,anchor+"\nexport const queryNotifications=(input:{cursor:string|null})=>request('/api/app/notifications/query',notificationPageSchema,notificationQuerySchema.parse(input));\nexport const readNotification=(input:{id:string})=>request('/api/app/notifications/read',notificationReceiptSchema,notificationReadSchema.parse(input));");
    }
    case 'apps/web/src/features/workspace/location.ts':{
      const types=replace(content,"'security'|'admin'|'notFound'","'security'|'admin'|'notifications'|'notFound'");
      const routes=replace(types,"'/app/admin':'admin'}","'/app/admin':'admin','/app/notifications':'notifications'}");
      return replace(routes,"  {path:'/app',route:'dashboard',label:'dashboard'},","  {path:'/app',route:'dashboard',label:'dashboard'},\n  {path:'/app/notifications',route:'notifications',label:'notifications'},");
    }
    case 'apps/web/src/app/App.tsx':{
      const imported=replace(content,"import { AdminPanel } from '../features/admin/AdminPanel';","import { AdminPanel } from '../features/admin/AdminPanel';\nimport { NotificationPanel } from '../features/notifications/NotificationPanel';");
      return replace(imported,"const content=route==='dashboard'?undefined:route==='notFound'?", "const content=route==='dashboard'?undefined:route==='notifications'?<NotificationPanel copy={copy} locale={preferences.locale} onDenied={refresh}/>:route==='notFound'?");
    }
    case 'apps/web/src/features/preferences/messages.ts':{
      const en="  administration:'Users',";
      const uk="  administration:'Користувачі',";
      return replace(replace(content,en,"  notifications:'Notifications',accountAccessChanged:'Account access changed',unreadNotification:'Unread',readNotification:'Read',markNotificationRead:'Mark as read',noNotifications:'No notifications yet.',\n"+en),uk,"  notifications:'Сповіщення',accountAccessChanged:'Доступ до акаунта змінено',unreadNotification:'Непрочитано',readNotification:'Прочитано',markNotificationRead:'Позначити як прочитане',noNotifications:'Сповіщень поки немає.',\n"+uk);
    }
    case 'tests/auth-local.test.ts':{
      let result=replace(content,"import { authAdminResponseSchema,","import { captureNotificationSessions,proveRevokedNotificationStores } from './notification-fixtures';\nimport { authAdminResponseSchema,");
      result=replace(result,"  await migrate(db,migrations);","  await migrate(db,migrations);\n  await migrate(db,['0007_notification_reads.sql']);");
      result=replace(result,"    await migrate(upgrade,migrations.slice(-1));","    await migrate(upgrade,migrations.slice(-1));\n    await migrate(upgrade,['0007_notification_reads.sql']);");
      const anchor="    expect((await db.prepare('SELECT count(*) AS n FROM app_access_audit WHERE target_user_id=?').bind(member.user.id).first())?.n).toBe(1);";
      result=replace(result,anchor,anchor+`
    // Real event from the committed access transition, scoped to its recipient.
    const note=(session:string,route:'query'|'read',input:unknown,headers:Record<string,string>={})=>app.request(origin+'/api/app/notifications/'+route,{method:'POST',headers:{Cookie:session,Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(input)},env());
    const ownEvent=(await (await note(member.cookie,'query',{cursor:null})).json()).items[0];
    expect(ownEvent).toMatchObject({id:winningInput.operationId,previousRole:'member',nextRole:'admin',readAt:null});
    expect(ownEvent).not.toHaveProperty('actor_user_id');
    const adminInbox=await (await note(admin.cookie,'query',{cursor:null})).json();
    expect(adminInbox.items.some((event:{id:string})=>event.id===ownEvent.id)).toBe(false);
    expect((await note(admin.cookie,'query',{cursor:ownEvent.id})).status).toBe(400);
    expect((await note(admin.cookie,'read',{id:ownEvent.id})).status).toBe(404);
    expect((await note('','query',{cursor:null})).status).toBe(401);
    expect((await note(member.cookie,'read',{id:ownEvent.id},{Origin:'https://foreign.invalid'})).status).toBe(403);
    const read=await note(member.cookie,'read',{id:ownEvent.id});
    expect(read.status).toBe(200);expect(read.headers.get('Cache-Control')).toBe('no-store');
    const receipt=await read.json();
    expect(await (await note(member.cookie,'read',{id:ownEvent.id})).json()).toEqual(receipt);
    expect((await (await note(member.cookie,'query',{cursor:null})).json()).items[0].readAt).toBe(receipt.readAt);
    await expect(db.prepare('UPDATE app_notification_read SET read_at=read_at+1 WHERE operation_id=?').bind(ownEvent.id).run()).rejects.toThrow();
    // Synthetic load fixtures in the disposable D1, exercising stable ties and
    // bounded own-event pages without any real data or access-state changes.
    const loadIds=Array.from({length:26},()=>randomUUID()).sort().reverse(),tiedTime=Date.now()+1000;
    for(const [i,id] of loadIds.entries())await db.prepare("INSERT INTO app_access_audit(operation_id,actor_user_id,target_user_id,previous_role,next_role,previous_state,next_state,previous_revision,next_revision,occurred_at) VALUES(?,?,?,'member','admin','active','active',?,?,?)").bind(id,admin.user.id,member.user.id,1000+i,1001+i,tiedTime).run();
    const firstNotifications=await (await note(member.cookie,'query',{cursor:null})).json();
    expect(firstNotifications.items).toHaveLength(25);
    expect((firstNotifications.items as {id:string}[]).map(event=>event.id)).toEqual(loadIds.slice(0,25));
    const secondNotifications=await (await note(member.cookie,'query',{cursor:firstNotifications.nextCursor})).json();
    expect(secondNotifications.items).toHaveLength(2);expect(secondNotifications.nextCursor).toBeNull();
    expect(secondNotifications.items[0].id).toBe(loadIds[25]);
    expect(new Set([...(firstNotifications.items as {id:string}[]),...(secondNotifications.items as {id:string}[])].map(event=>event.id)).size).toBe(27);`);
      const beforeDecision="    const decisions=await Promise.all([change(admin.cookie,suspend),change(member.cookie,competing)]);";
      result=replace(result,beforeDecision,"    const priorSessionIds=await captureNotificationSessions(db,[admin,member]);\n"+beforeDecision);
      const revoked="    expect((await list(loser.cookie)).status).toBe(401);";
      return replace(result,revoked,revoked+`
    expect((await note(loser.cookie,'query',{cursor:null})).status).toBe(401);
    await proveRevokedNotificationStores(db,loser.user,priorSessionIds,decisions[0].ok,suspend.operationId,competing.operationId);`);
    }
    case 'tests/auth-ui.spec.ts':{
      const anchor="  expect(localQuery(bootstrapQuery(email))).toHaveLength(1);\n  await page.reload();\n  await expect(page.getByRole('heading',{name:'User administration'})).toBeVisible();";
      return replace(content,anchor,anchor+`
  await page.goto('/app/notifications');
  await expect(page.getByRole('heading',{name:'Notifications'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Account access changed'})).toBeVisible();
  await page.getByRole('button',{name:'Mark as read'}).click();
  await expect(page.getByRole('button',{name:'Read',exact:true})).toHaveAttribute('aria-disabled','true');
  await page.reload();
  await expect(page.getByRole('button',{name:'Read',exact:true})).toHaveAttribute('aria-disabled','true');
  const notificationsAxe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();expect(notificationsAxe.violations).toEqual([]);
  await page.goto('/app/admin');
  await expect(page.getByRole('heading',{name:'User administration'})).toBeVisible();`);
    }
    case 'scripts/local-restore-proof.mjs':{
      let result=replace(content,"  last_operation_id='fixture-suspension',last_actor_user_id='fixture-admin' WHERE user_id='fixture-member';","  last_operation_id='fixture-suspension',last_actor_user_id='fixture-admin' WHERE user_id='fixture-member';\nINSERT INTO app_notification_read(operation_id,read_at) VALUES('fixture-suspension',1735689600000);");
      result=replace(result,'  (SELECT count(*) FROM app_access_audit) AS audit,','  (SELECT count(*) FROM app_access_audit) AS audit,\n  (SELECT count(*) FROM app_notification_read) AS readReceipts,\n  (SELECT read_at FROM app_notification_read WHERE operation_id=\'fixture-suspension\') AS readAt,');
      result=replace(result,'row.audit!==2||row.sessions!==0','row.audit!==2||row.readReceipts!==1||row.readAt!==1735689600000||row.sessions!==0');
      const auditDenial="    denied(target,\"UPDATE app_access_audit SET next_state='active' WHERE operation_id='fixture-suspension'\",'access audit immutable');";
      return replace(result,auditDenial,auditDenial+"\n    denied(target,\"UPDATE app_notification_read SET read_at=read_at+1 WHERE operation_id='fixture-suspension'\",'notification read receipt immutable');");
    }
    default:return content;
  }
}
