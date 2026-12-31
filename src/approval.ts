function replace(content:string,before:string,after:string):string{
  const first=content.indexOf(before);
  if(first<0||content.indexOf(before,first+before.length)>=0)throw Error('Approval integration anchor missing or ambiguous.');
  return content.slice(0,first)+after+content.slice(first+before.length);
}
function migration(content:string,target:'db'|'upgrade'){
  const indent=target==='db'?'  ':'    ';
  const base=target==='db'?'await migrate(db,migrations);':'await migrate(upgrade,migrations.slice(-1));';
  const candidates=['0014_team_invites.sql','0013_tenant_isolation.sql','0012_google_identity.sql','0011_webhook_receipts.sql','0010_usage_analytics.sql','0009_api_keys.sql','0008_private_storage.sql','0007_notification_reads.sql'].map(file=>"await migrate("+target+",['"+file+"']);").concat(base);
  const anchor=candidates.find(candidate=>content.includes(indent+candidate));
  if(!anchor)throw Error('Approval migration anchor missing.');
  return replace(content,indent+anchor,indent+anchor+"\n"+indent+"await migrate("+target+",['0015_admin_approval.sql']);");
}
export function approvalManifest(file:string,content:string):string{
  switch(file){
    case 'apps/api/src/features/admin/store.ts':{
      const guarded=replace(content,"NOT (?='admin' AND ?='active')","NOT (?='active')");
      return replace(guarded,"...actorArgs(actor),input.role,input.state).run();","...actorArgs(actor),input.state).run();");
    }
    case 'apps/api/src/features/auth/routes.ts':{
      const anchor="  const response=await auth.handler(providerRequest(request,credential));\n  if(!response.ok)return providerFailure(response);";
      const login=replace(content,anchor,"  const response=await auth.handler(providerRequest(request,credential)).catch(()=>null);\n  if(!response)return authFailure(before.success?503:401);\n  if(!response.ok)return !before.success&&response.status!==429?authFailure(401):providerFailure(response);");
      return replace(login,"response.headers.get('Retry-After')","response.headers.get('Retry-After')??response.headers.get('X-Retry-After')");
    }
    case 'apps/web/src/features/admin/AdminPanel.tsx':{
      const imported=replace(content,"import { useCallback,useEffect,useRef,useState,type FormEvent,type ChangeEvent } from 'react';","import { useCallback,useEffect,useRef,useState,type FormEvent,type ChangeEvent } from 'react';\nimport { accountStateLabel } from './approval-label';");
      const label=replace(imported,"copy[user.role]+' · '+copy[user.state]","copy[user.role]+' · '+accountStateLabel(user,copy)");
      return replace(label,"(role==='admin'&&state==='active'&&!user.emailVerified)","(state==='active'&&!user.emailVerified)");
    }
    case 'apps/web/src/features/admin/DirectoryControls.tsx':{
      const imported="import { accountStateLabel } from './approval-label';\n"+content;
      return replace(imported,"cell:row=>copy[row.state]","cell:row=>accountStateLabel(row,copy)");
    }
    case 'apps/web/src/features/preferences/messages.ts':
      return replace(replace(content,"  administration:'Users',","  pendingApproval:'Pending approval',\n  administration:'Users',"),"  administration:'Користувачі',","  pendingApproval:'Очікує погодження',\n  administration:'Користувачі',");
    case 'apps/web/src/features/auth/messages.ts':{
      const en=replace(content,"verified:'Email verified. You can now sign in.',","approvalHint:'A new account requires administrator approval after verification.',verified:'Email verified. Administrator approval is required before sign-in.',");
      return replace(en,"verified:'Пошту підтверджено. Тепер можна увійти.',","approvalHint:'Новий акаунт потребує погодження адміністратора після підтвердження.',verified:'Пошту підтверджено. Для входу потрібне погодження адміністратора.',");
    }
    case 'apps/web/src/features/auth/AuthPanel.tsx':
      return replace(content,"    <h1 className=\"text-2xl font-bold\" id=\"auth-heading\">{copy[headingKeys[mode]]}</h1>","    <h1 className=\"text-2xl font-bold\" id=\"auth-heading\">{copy[headingKeys[mode]]}</h1>\n    {(mode==='login'||mode==='register')&&<p className=\"mt-2 text-sm text-subtle\">{copy.approvalHint}</p>}");
    case 'tests/auth-local.test.ts':{
      let result=migration(migration(replace(content,"import { authAdminResponseSchema,","import { approveSecondFixture } from './approval-fixtures';\nimport { authAdminResponseSchema,"),'db'),'upgrade');
      const initialDenied="    expect((await post('sign-in/email',{email:user.email,password:user.password})).status).toBe(401);";
      // This exact registration case must deny first-admin bootstrap before email verification.
      const mailAnchor="    const mail=await db.prepare(\"SELECT url FROM auth_local_mail WHERE purpose='verify_email' AND recipient=? ORDER BY created_at DESC LIMIT 1\").bind(user.email).first<{url:string}>();";
      result=replace(result,initialDenied+"\n"+mailAnchor,initialDenied+"\n    expect((await db.prepare(bootstrapQuery(user.email)).all()).results).toHaveLength(0);\n"+mailAnchor);
      const verification="    expect(verification.headers.getSetCookie()).toHaveLength(0);";
      result=replace(result,verification,verification+`
    expect((await post('sign-in/email',{email:user.email,password:user.password})).status).toBe(401);
    expect((await db.prepare('SELECT state FROM app_account_access WHERE user_id=(SELECT id FROM "user" WHERE email=?)').bind(user.email).first())?.state).toBe('suspended');
    expect((await db.prepare('SELECT count(*) AS n FROM session').first())?.n).toBe(0);
    const pendingStamp=new Date().toISOString();
    await expect(db.prepare('INSERT INTO session(id,expiresAt,token,createdAt,updatedAt,userId) SELECT ?,?,?,?,?,id FROM "user" WHERE email=?')
      .bind(randomUUID(),new Date(Date.now()+60000).toISOString(),randomUUID(),pendingStamp,pendingStamp,user.email).run()).rejects.toThrow();
    expect((await db.prepare(bootstrapQuery(user.email)).all()).results).toHaveLength(1);`);
      result=replace(result,"preferences:null,canAdmin:false","preferences:null,canAdmin:true");
      if(result.includes("expect(enabledSummary.canAdmin).toBe(false)")){
        result=replace(result,"expect(enabledSummary.canAdmin).toBe(false)","expect(enabledSummary.canAdmin).toBe(true)");
        result=replace(result,"flagsEnvironment)).status).toBe(403);\n    const malformed","flagsEnvironment)).status).toBe(200);\n    const malformed");
      }
      const second="    const users=[{email:user.email,password:'synthetic-reconciled-password-8'},{email:second.email,password:second.password}];";
      result=replace(result,second,"    await approveSecondFixture(app,env,origin,{email:user.email,password:'synthetic-reconciled-password-8'},second);\n    // Separate synthetic login checks use a fresh rate-limit window.\n    await db.prepare('DELETE FROM \"rateLimit\"').run();\n"+second);
      result=replace(result,"    for(const account of users){","    const expectedAdminStatuses=[200,403] as const;\n    for(const [index,account] of users.entries()){");
      result=replace(result,"      expect((await get('admin',{Cookie:cookie})).status).toBe(403);","      expect((await get('admin',{Cookie:cookie})).status).toBe(expectedAdminStatuses[index]);");
      result=replace(result,"    expect(results.map(r=>r.results.length).sort()).toEqual([0,1]);","    expect(results.map(r=>r.results.length).sort()).toEqual([0,0]);");
      result=replace(result,"    expect((await db.prepare('SELECT count(*) AS n FROM app_access_audit WHERE target_user_id=?').bind(member.user.id).first())?.n).toBe(1);","    expect((await db.prepare('SELECT count(*) AS n FROM app_access_audit WHERE target_user_id=?').bind(member.user.id).first())?.n).toBe(2);");
      const directory="    const input={...defaultDirectoryQuery,search:'DIRECTORY TIE',sort:'name',role:'member',state:'active'};";
      result=replace(result,directory,"    await db.prepare(\"UPDATE app_account_access SET state='active',revision=1,last_operation_id='fixture-directory-approval:'||user_id,last_actor_user_id=? WHERE user_id LIKE 'directory-%' AND state='suspended' AND revision=0\").bind(admin.id).run();\n"+directory);
      if(result.includes("expect(secondNotifications.items).toHaveLength(2)")){
        result=replace(result,"expect(secondNotifications.items).toHaveLength(2)","expect(secondNotifications.items).toHaveLength(3)");
        result=replace(result,".map(event=>event.id)).size).toBe(27)",".map(event=>event.id)).size).toBe(28)");
      }
      return replace(result,"      if(r.status===429)break;","      if(r.status===429){expect(r.headers.get('Retry-After')).toMatch(/^\\d+$/);break}");
    }
    case 'tests/auth-ui.spec.ts':{
      let result=replace(content,"  await expect(page.getByText('Email verified. You can now sign in.')).toBeVisible();","  await expect(page.getByText('Email verified. Administrator approval is required before sign-in.')).toBeVisible();\n  expect(localQuery(bootstrapQuery(email))).toHaveLength(1);");
      const old=`  // Ordinary verified account cannot access the direct admin route. Only the
  // existing explicitly authorized local operator CLI grants the first role.
  await page.goto('/app/admin');
  await expect(page.getByRole('heading',{name:'Administrator access is required.'})).toBeVisible();
  await expect(page.getByText('403',{exact:true})).toBeVisible();
  if(testInfo.project.name==='mobile')await page.getByRole('button',{name:'Open navigation'}).click();
  await expect(page.getByRole('link',{name:'Users',exact:true})).toHaveCount(0);
  if(testInfo.project.name==='mobile')await page.keyboard.press('Escape');
  expect((await page.request.get('/api/app/admin/users')).status()).toBe(403);
  expect(localQuery(bootstrapQuery(email))).toHaveLength(1);`;
      result=replace(result,old,`  // The first verified operator was explicitly approved by bootstrap before login.
  await page.goto('/app/admin');
  await expect(page.getByRole('heading',{name:'User administration'})).toBeVisible();
  expect((await page.request.get('/api/app/admin/users')).status()).toBe(200);
  expect(localQuery(bootstrapQuery(email))).toHaveLength(0);`);
      const second="    await expect(member.getByText('Email verified. You can now sign in.')).toBeVisible();";
      result=replace(result,second,`    await expect(member.getByText('Email verified. Administrator approval is required before sign-in.')).toBeVisible();
    expect((await member.request.post('/api/auth/sign-in/email',{headers:{Origin:'http://127.0.0.1:5173'},data:{email:secondEmail,password}})).status()).toBe(401);
    await page.reload();
    await page.getByLabel('Search by name or email').fill(secondEmail);
    await page.getByRole('button',{name:'Apply filters'}).click();
    await expect(page.getByText('Pending approval',{exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Manage — '+secondEmail}).click();
    const approvalForm=page.getByRole('form',{name:'Synthetic Member'});
    await approvalForm.getByRole('combobox',{name:'Account state — '+secondEmail}).selectOption('active');
    await approvalForm.getByRole('button',{name:'Save changes'}).click();
    await page.getByRole('dialog',{name:'Confirm access change'}).getByRole('button',{name:'Confirm change'}).click();
    await expect(page.getByRole('status')).toContainText('Changes saved');`);
      result=replace(result,"  test.setTimeout(60000);","  test.setTimeout(90000);");
      const login="    await member.getByRole('button',{name:'Sign in'}).click();\n    await expect(member).toHaveURL(/\\/app$/);";
      return replace(result,login,`    const attempt=()=>Promise.all([
      member.waitForResponse(response=>new URL(response.url()).pathname==='/api/auth/sign-in/email'&&response.request().method()==='POST'),
      member.getByRole('button',{name:'Sign in'}).click(),
    ]).then(([response])=>response);
    let response=await attempt();
    if(response.status()===429){
      // Pending login legitimately consumes a slot. Observe the real retry
      // interval rather than clearing or weakening the browser rate limiter.
      const retry=response.headers()['retry-after'];expect(retry).toMatch(/^\\d+$/);
      const interval=Number(retry);
      expect(interval).toBeGreaterThanOrEqual(0);expect(interval).toBeLessThanOrEqual(10);
      await new Promise(resolve=>setTimeout(resolve,(interval+1)*1000));
      response=await attempt();
    }
    expect(response.status()).toBe(200);
    await expect(member).toHaveURL(/\\/app$/);`);
    }
    case 'tests/google-fixtures.ts':{
      const anchor="    const first=await begin();\n    const login=await callback(first);";
      const imported=replace(content,"import { expect,vi } from 'vitest';","import { expect,vi } from 'vitest';\nimport { approvePendingGoogleFixture } from './approval-fixtures';");
      const approved=replace(imported,anchor,`    const initial=await callback(await begin());
    expect(initial.headers.get('location')).toBe('/?auth=google_failed');
    await approvePendingGoogleFixture(env().DB!,testEmail);
    const first=await begin();
    const login=await callback(first);`);
      return replace(approved,"await transition('suspended',1);await transition('active',2);","await transition('suspended',2);await transition('active',3);");
    }
    case 'scripts/worker-auth-proof.mjs':{
      let result=replace(content,"  const login=await post('sign-in/email',{email:user.email,password:user.password});","  assert.equal((await post('sign-in/email',{email:user.email,password:user.password})).status,401,'pending verified account cannot sign in');\n  assert.equal((await db.prepare(bootstrapQuery(user.email)).all()).results.length,1);\n  const login=await post('sign-in/email',{email:user.email,password:user.password});");
      const anchor="  assert.equal((await mf.dispatchFetch(prefix+'admin',{headers:{Cookie:cookie}})).status,403);\n  assert.equal((await db.prepare(bootstrapQuery(user.email)).all()).results.length,1);";
      return replace(result,anchor,"  assert.equal((await mf.dispatchFetch(prefix+'admin',{headers:{Cookie:cookie}})).status,200);\n  assert.equal((await db.prepare(bootstrapQuery(user.email)).all()).results.length,0);");
    }
    case 'scripts/local-restore-proof.mjs':{
      const anchor="INSERT INTO app_first_administrator(singleton,user_id,granted_at) VALUES(1,'fixture-admin',1735689600000);";
      let result=replace(content,anchor,anchor+"\nUPDATE app_account_access SET state='active',revision=1,last_operation_id='fixture-approval',last_actor_user_id='fixture-admin' WHERE user_id='fixture-member';");
      const auditCount=result.includes('row.teamMemberRevision')?4:3;
      if(result.includes("INSERT INTO app_team_invite(invite_id")){
        const seed="INSERT INTO \"user\"(id,name,email,emailVerified,createdAt,updatedAt) VALUES('fixture-team-member','Synthetic Team Member','team@example.invalid',1,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);";
        result=replace(result,seed,seed+"\nUPDATE app_account_access SET state='active',revision=1,last_operation_id='fixture-team-approval',last_actor_user_id='fixture-admin' WHERE user_id='fixture-team-member';");
      }
      result=replace(result,'row.audit!==2','row.audit!=='+auditCount);
      return replace(result,'row.memberRevision!==1','row.memberRevision!==2');
    }
    default:return content;
  }
}
