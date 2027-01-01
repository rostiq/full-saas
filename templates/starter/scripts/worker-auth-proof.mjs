import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync,readdirSync } from 'node:fs';
import { Miniflare } from 'miniflare';
import { bootstrapQuery } from './local-admin-bootstrap-query.mjs';

const origin='http://127.0.0.1:5173';
const prefix=origin+'/api/auth/';
const mf=new Miniflare({
  host:'127.0.0.1',port:0,cf:false,telemetry:{enabled:false},
  workers:[{config:{
    name:'generated-auth-worker-proof',compatibilityDate:'2026-12-29',
    manifest:{mainModule:'index.js',modulesRoot:process.cwd(),modules:{
      'index.js':{type:'esm',contents:readFileSync('apps/api/.worker-dist/index.js','utf8')},
    }},
    env:{DB:{type:'d1',id:randomUUID()},FULL_SAAS_AUTH_MODE:{type:'text',value:'local'},BETTER_AUTH_SECRET:{type:'text',value:randomBytes(32).toString('base64url')}},
  }}],
});
const user={name:'Worker proof',email:'worker-proof@example.invalid',password:'synthetic-strong-password-3'};
const post=(route,body,headers={})=>mf.dispatchFetch(prefix+route,{
  method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body),
});
try{
  const db=await mf.getD1Database('DB','generated-auth-worker-proof');
  const required=['0001_init.sql','0002_auth.sql','0003_recovery.sql','0004_first_administrator.sql','0005_profile_preferences.sql','0006_account_access.sql','0020_admin_audit_page.sql'];
  const migrations=readdirSync('apps/api/migrations').filter(name=>/^\d{4}_.+\.sql$/u.test(name)).sort();
  assert.ok(required.every(file=>migrations.includes(file)),'core migrations are present');
  // Exercise the selected generated application schema, including all optional migration guards.
  for(const file of migrations){
    const source=readFileSync('apps/api/migrations/'+file,'utf8'),separator=source.includes('-- statement-breakpoint')?'-- statement-breakpoint':';';
    for(const stmt of source.split(separator).map(s=>s.trim()).filter(Boolean))await db.prepare(stmt).run();
  }
  const signup=await post('sign-up/email',user);
  assert.equal(signup.status,202,'built workerd signup');assert.deepEqual(await signup.json(),{accepted:true});
  const mail=await db.prepare("SELECT url FROM auth_local_mail WHERE purpose='verify_email' AND recipient=? ORDER BY created_at DESC LIMIT 1").bind(user.email).first();
  assert.ok(mail?.url,'isolated mail delivery');
  const verification=await mf.dispatchFetch(mail.url,{redirect:'manual'});assert.ok([200,303].includes(verification.status),'verification route');
  const login=await post('sign-in/email',{email:user.email,password:user.password});
  assert.equal(login.status,200,'built workerd login');
  const data=await login.json();assert.equal(data.user.email,user.email);assert.equal(Object.hasOwn(data,'token'),false);
  const session=login.headers.get('set-cookie');assert.ok(session?.includes('HttpOnly'),'HttpOnly session cookie');
  const cookie=session.split(';')[0];
  const workspace=origin+'/api/app/summary';
  assert.equal((await mf.dispatchFetch(workspace)).status,401);
  const summary=await mf.dispatchFetch(workspace,{headers:{Cookie:cookie}});
  assert.equal(summary.status,200);assert.equal((await summary.json()).health.database,'up');
  const profile=origin+'/api/app/profile';
  assert.equal((await mf.dispatchFetch(profile)).status,401);
  const beforeProfile=await mf.dispatchFetch(profile,{headers:{Cookie:cookie}});assert.equal(beforeProfile.status,200);
  assert.equal((await beforeProfile.json()).revision,0);
  const saved=await mf.dispatchFetch(profile,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({name:'Synthetic worker name',locale:'uk',theme:'dark',expectedRevision:0})});
  assert.equal(saved.status,200);assert.equal((await saved.json()).revision,1);
  const persisted=await mf.dispatchFetch(workspace,{headers:{Cookie:cookie}});assert.deepEqual((await persisted.json()).preferences,{locale:'uk',theme:'dark'});
  const status=await mf.dispatchFetch(prefix+'session',{headers:{Cookie:cookie}});assert.equal(status.status,200);
  assert.equal((await status.json()).user.emailVerified,true);
  assert.equal((await mf.dispatchFetch(prefix+'admin',{headers:{Cookie:cookie}})).status,403);
  assert.equal((await db.prepare(bootstrapQuery(user.email)).all()).results.length,1);
  assert.equal((await mf.dispatchFetch(prefix+'admin',{headers:{Cookie:cookie}})).status,200);
  const adminUsers=origin+'/api/app/admin/users';
  const audit=origin+'/api/app/admin/audit';
  assert.equal((await mf.dispatchFetch(audit)).status,401);
  const history=await mf.dispatchFetch(audit,{headers:{Cookie:cookie}});assert.equal(history.status,200);
  assert.equal(history.headers.get('cache-control'),'no-store');
  const auditPage=await history.json();assert.equal(auditPage.items.length,1);
  assert.equal(auditPage.items[0].actorId,data.user.id);assert.equal(auditPage.items[0].nextRole,'admin');
  assert.equal(Object.hasOwn(auditPage.items[0],'email'),false);
  assert.equal((await mf.dispatchFetch(adminUsers)).status,401);
  const directory=await mf.dispatchFetch(adminUsers,{headers:{Cookie:cookie}});assert.equal(directory.status,200);
  const adminPage=await directory.json();assert.equal(adminPage.users.length,1);assert.equal(adminPage.users[0].role,'admin');
  const filtered=await mf.dispatchFetch(adminUsers+'/query',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},
    body:JSON.stringify({search:'worker',role:'admin',state:'active',sort:'name',direction:'asc',cursor:null})});
  assert.equal(filtered.status,200);assert.equal((await filtered.json()).users[0].id,data.user.id);
  assert.equal((await mf.dispatchFetch(origin+'/api/app/admin/access',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify({userId:data.user.id,role:'member',state:'active',expectedRevision:adminPage.users[0].revision,operationId:randomUUID()})})).status,403);
  const recovery=await post('request-password-reset',{email:user.email});assert.equal(recovery.status,202);
  const resetMail=await db.prepare("SELECT url FROM auth_local_mail WHERE purpose='reset_password' AND recipient=?").bind(user.email).first();
  assert.ok(resetMail?.url);
  const token=new URLSearchParams(new URL(resetMail.url).hash.slice(1)).get('reset');
  const newPassword='synthetic-new-worker-password-4';
  const reset=await post('reset-password',{token,newPassword});assert.equal(reset.status,200);
  const newLogin=await post('sign-in/email',{email:user.email,password:newPassword});assert.equal(newLogin.status,200);
  const newSession=newLogin.headers.get('set-cookie');assert.ok(newSession);
  const newCookie=newSession.split(';')[0];
  const out=await post('sign-out',{}, {Cookie:newCookie});assert.equal(out.status,200);
  assert.equal((await mf.dispatchFetch(prefix+'session',{headers:{Cookie:cookie}})).status,401);
  assert.equal((await mf.dispatchFetch(workspace,{headers:{Cookie:cookie}})).status,401);
  assert.equal((await mf.dispatchFetch(workspace,{headers:{Cookie:newCookie}})).status,401);
  console.log('Built Worker: local verification, real credential login, password recovery, session, admin authorization and revocation passed.');
}finally{await mf.dispose()}
