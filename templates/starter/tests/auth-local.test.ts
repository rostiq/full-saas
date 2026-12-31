import { afterAll,beforeAll,describe,expect,it,vi } from 'vitest';
import { Miniflare } from 'miniflare';
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createApp } from '../apps/api/src/app';
import { authAdminResponseSchema,authIdentityResponseSchema,workspaceSummarySchema,profileSchema,adminUserPageSchema,adminAuditPageSchema,adminUserSchema,defaultDirectoryQuery } from '@full-saas/contracts';
import { bootstrapQuery } from '../scripts/local-admin-bootstrap-query.mjs';

const origin='http://127.0.0.1:5173',path='/api/auth/';
const secret=randomBytes(32).toString('base64url');
const user={name:'Synthetic Tester',email:'synthetic@example.invalid',password:'synthetic-strong-password-1'};
const app=createApp(async()=>true);
let mf:Miniflare,db:D1Database;
let sessionCookie:string;
const env=()=>({DB:db,FULL_SAAS_AUTH_MODE:'local',BETTER_AUTH_SECRET:secret});
function post(route:string,body:unknown,headers:Record<string,string>={},bindings=env()){
  return app.request(origin+path+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)},bindings);
}
function get(route:string,headers:Record<string,string>={},bindings=env()){
  return app.request(origin+path+route,{headers},bindings);
}
function pauseSessionInsert(db:D1Database){
  let reached:()=>void=()=>{},resume:()=>void=()=>{};
  const barrier=new Promise<void>(resolve=>{reached=resolve});
  const gate=new Promise<void>(resolve=>{resume=resolve});
  let stopped=false;
  function wrap(stmt:D1PreparedStatement,sql:string):D1PreparedStatement{
    return new Proxy(stmt,{get(target,key){
      if(key==='bind')return (...args:unknown[])=>wrap(target.bind(...args),sql);
      const value=Reflect.get(target,key);
      if(typeof value!=='function')return value;
      if(key==='all'||key==='run'||key==='first'||key==='raw')return async(...args:unknown[])=>{
        if(!stopped&&/^insert into ["`]?session\b/i.test(sql)){stopped=true;reached();await gate}
        return Reflect.apply(value,target,args);
      };
      return value.bind(target);
    }});
  }
  const racingDb=new Proxy(db,{get(target,key){
    if(key==='prepare')return (sql:string)=>wrap(target.prepare(sql),sql);
    const value=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;
  }});
  return {racingDb,barrier,resume};
}
const migrations=['0001_init.sql','0002_auth.sql','0003_recovery.sql','0004_first_administrator.sql','0005_profile_preferences.sql','0006_account_access.sql'];
async function migrate(database:D1Database,files:string[]){
  for(const file of files){
    const source=readFileSync('apps/api/migrations/'+file,'utf8'),separator=source.includes('-- statement-breakpoint')?'-- statement-breakpoint':';';
    for(const stmt of source.split(separator).map(s=>s.trim()).filter(Boolean))await database.prepare(stmt).run();
  }
}
beforeAll(async()=>{
  mf=new Miniflare({host:'127.0.0.1',port:0,cf:false,telemetry:{enabled:false},workers:[{config:{
    name:'local-auth',compatibilityDate:'2026-12-29',manifest:{mainModule:'index.js',modulesRoot:process.cwd(),modules:{
      'index.js':{type:'esm',contents:'export default {fetch(){return new Response("fixture")}}'},
    }},env:{DB:{type:'d1',id:randomUUID()},DB_UPGRADE:{type:'d1',id:randomUUID()}},
  }}]});
  db=await mf.getD1Database('DB','local-auth') as unknown as D1Database;
  await migrate(db,migrations);
  await migrate(db,['0020_admin_audit_page.sql']);
});
afterAll(async()=>{await mf?.dispose()});

describe('guarded local identity API using actual generated D1 migrations',()=>{
  it('upgrades existing accounts preserving only the explicit administrator grant',async()=>{
    const upgrade=await mf.getD1Database('DB_UPGRADE','local-auth') as unknown as D1Database;
    await migrate(upgrade,migrations.slice(0,-1));
    const timestamp=new Date().toISOString();
    for(const id of ['existing-admin','existing-member']){
      await upgrade.prepare('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt,profile_revision,preferred_locale,preferred_theme) VALUES(?,?,?,?,?,?,?,?,?)')
        .bind(id,id,id+'@example.invalid',1,timestamp,timestamp,4,'uk','dark').run();
    }
    await upgrade.prepare('INSERT INTO app_first_administrator(singleton,user_id,granted_at) VALUES(1,?,?)').bind('existing-admin',Date.now()).run();
    await migrate(upgrade,migrations.slice(-1));
    await migrate(upgrade,['0020_admin_audit_page.sql']);
    expect((await upgrade.prepare('SELECT user_id,role,state,revision FROM app_account_access ORDER BY user_id').all()).results).toEqual([
      {user_id:'existing-admin',role:'admin',state:'active',revision:0},
      {user_id:'existing-member',role:'member',state:'active',revision:0},
    ]);
    expect((await upgrade.prepare('SELECT profile_revision,preferred_locale,preferred_theme FROM "user" WHERE id=?').bind('existing-member').first())).toEqual({profile_revision:4,preferred_locale:'uk',preferred_theme:'dark'});
    expect((await upgrade.prepare('SELECT user_id FROM app_first_administrator WHERE singleton=1').first())?.user_id).toBe('existing-admin');
    await expect(upgrade.prepare("UPDATE app_account_access SET role='member',revision=revision+1,last_operation_id='synthetic-invalid',last_actor_user_id='existing-member' WHERE user_id='existing-admin'").run()).rejects.toThrow();
  });
  it('fails closed outside explicit loopback configuration, blocks unknown routes and bad origin/role claims',async()=>{
    expect((await app.request(origin+path+'session')).status).toBe(503);
    expect((await app.request('https://foreign.invalid/api/auth/session',{},env())).status).toBe(503);
    expect((await get('session')).status).toBe(401);
    expect((await get('mailbox')).status).toBe(404);
    expect((await post('reset-password',{token:'synthetic',newPassword:user.password})).status).toBe(400);
    expect((await post('sign-up/email',{...user,role:'admin'})).status).toBe(400);
    expect((await post('sign-up/email',user,{Origin:'https://foreign.invalid'})).status).toBe(403);
    expect((await post('sign-up/email',user,{'Sec-Fetch-Site':'cross-site'})).status).toBe(403);
    expect((await post('sign-up/email',{...user,name:'a'.repeat(20000)})).status).toBe(413);
  });
  it('registers a real account, hides duplicate status and verifies via isolated local mail',async()=>{
    const signup=await post('sign-up/email',user);
    expect(signup.status).toBe(202);
    expect(await signup.json()).toEqual({accepted:true});
    expect(signup.headers.getSetCookie()).toHaveLength(0);
    const duplicate=await post('sign-up/email',user);
    expect(duplicate.status).toBe(202);
    expect(await duplicate.json()).toEqual({accepted:true});
    expect((await db.prepare('SELECT count(*) AS n FROM "user" WHERE email=?').bind(user.email).first())?.n).toBe(1);
    expect((await post('sign-in/email',{email:user.email,password:user.password})).status).toBe(401);
    const mail=await db.prepare("SELECT url FROM auth_local_mail WHERE purpose='verify_email' AND recipient=? ORDER BY created_at DESC LIMIT 1").bind(user.email).first<{url:string}>();
    expect(mail).not.toBeNull();
    if(!mail)throw Error('local verification was not delivered');
    const link=new URL(mail.url);expect(link.origin).toBe(origin);expect(link.pathname).toBe(path+'verify-email');
    const verification=await app.request(link.href,{},env());
    expect([200,303]).toContain(verification.status);
    expect((await db.prepare('SELECT emailVerified AS verified FROM "user" WHERE email=?').bind(user.email).first())?.verified).toBe(1);
    expect(verification.headers.getSetCookie()).toHaveLength(0);
  });
  it('returns only verified identity, never a raw session token; signs out server-side',async()=>{
    const workspace=()=>origin+'/api/app/summary';
    expect((await app.request(workspace(),{},env())).status).toBe(401);
    const login=await post('sign-in/email',{email:user.email,password:user.password});
    expect(login.status).toBe(200);
    const payload=authIdentityResponseSchema.parse(await login.json());
    expect(payload.user.email).toBe(user.email);
    const cookies=login.headers.getSetCookie();const cookie=cookies.find(value=>value.includes('session_token='));
    expect(cookie).toBeDefined();
    if(!cookie)throw Error('No HttpOnly session cookie');
    expect(cookie).toMatch(/HttpOnly/i);expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).not.toMatch(/Domain=/i);expect(login.headers.get('Cache-Control')).toBe('no-store');
    sessionCookie=cookie.split(';')[0]??'';
    const status=await get('session',{Cookie:sessionCookie});
    expect(status.status).toBe(200);expect(authIdentityResponseSchema.parse(await status.json()).user.id).toBe(payload.user.id);
    const summary=await app.request(workspace(),{headers:{Cookie:sessionCookie}},env());
    expect(summary.status).toBe(200);expect(summary.headers.get('Cache-Control')).toBe('no-store');
    expect(workspaceSummarySchema.parse(await summary.json())).toEqual({user:payload.user,health:{status:'ready',api:'up',database:'up'},preferences:null,canAdmin:false});
    expect((await app.request(workspace(),{headers:{Cookie:sessionCookie,Origin:'https://foreign.invalid'}},env())).status).toBe(403);
    expect((await post('sign-out',{}, {Origin:'https://foreign.invalid',Cookie:sessionCookie})).status).toBe(403);
    const out=await post('sign-out',{}, {Cookie:sessionCookie});
    expect(out.status).toBe(200);expect(await out.json()).toEqual({signedOut:true});
    expect((await get('session',{Cookie:sessionCookie})).status).toBe(401);
    expect((await app.request(workspace(),{headers:{Cookie:sessionCookie}},env())).status).toBe(401);
    expect((await db.prepare('SELECT count(*) AS n FROM session').first())?.n).toBe(0);
  });
  it('denies a workspace query whose verified session was revoked before the scoped readiness read',async()=>{
    await db.prepare('DELETE FROM "rateLimit"').run();
    const login=await post('sign-in/email',{email:user.email,password:user.password});
    expect(login.status).toBe(200);
    const cookie=login.headers.getSetCookie().find(value=>value.includes('session_token='))?.split(';')[0];
    if(!cookie)throw Error('Session cookie missing');
    let revoked=false;
    const racing=new Proxy(db,{get(target,key){
      if(key==='prepare')return (sql:string)=>{
        const stmt=target.prepare(sql);
        if(!sql.includes('SELECT EXISTS(SELECT 1 FROM app_metadata'))return stmt;
        return new Proxy(stmt,{get(object,property){
          if(property==='bind')return (...args:unknown[])=>{
            const bound=object.bind(...args);return new Proxy(bound,{get(prepared,field){
              if(field==='first')return async()=>{
                revoked=true;await db.prepare('DELETE FROM session WHERE id=?').bind(args[0]).run();return prepared.first();
              };
              const value=Reflect.get(prepared,field);return typeof value==='function'?value.bind(prepared):value;
            }});
          };
          const value=Reflect.get(object,property);return typeof value==='function'?value.bind(object):value;
        }});
      };
      const value=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;
    }});
    const result=await app.request(origin+'/api/app/summary',{headers:{Cookie:cookie}},{...env(),DB:racing});
    expect(result.status).toBe(401);expect(revoked).toBe(true);
  });
  async function recoveryToken(email:string){
    const result=await post('request-password-reset',{email});
    expect(result.status).toBe(202);
    expect(await result.json()).toEqual({accepted:true});
    const mail=await db.prepare("SELECT url FROM auth_local_mail WHERE recipient=? AND purpose='reset_password' ORDER BY created_at DESC LIMIT 1").bind(email).first<{url:string}>();
    if(!mail)throw Error('Reset email missing');
    const url=new URL(mail.url);
    expect(url.origin).toBe(origin);expect(url.pathname).toBe('/');expect(url.search).toBe('');
    const token=new URLSearchParams(url.hash.slice(1)).get('reset');
    if(!token)throw Error('Reset token missing');
    const grant=await db.prepare('SELECT token_digest FROM auth_recovery_grant WHERE user_id=(SELECT id FROM user WHERE email=?)').bind(email).first<{token_digest:string}>();
    expect(grant?.token_digest).toMatch(/^[a-f0-9]{64}$/);expect(grant?.token_digest).not.toBe(token);
    return token;
  }
  it('invalidates sessions on password change and fences a login whose verified password predates the change',async()=>{
    // Synthetic fixture only: separate provider-client call pauses just before its session INSERT.
    await db.prepare('DELETE FROM "rateLimit"').run();
    const oldLogin=await post('sign-in/email',{email:user.email,password:user.password});
    expect(oldLogin.status).toBe(200);
    const oldCookie=oldLogin.headers.getSetCookie().find(value=>value.includes('session_token='))?.split(';')[0];
    expect(oldCookie).toBeDefined();
    const {racingDb,barrier,resume}=pauseSessionInsert(db);
    const pending=post('sign-in/email',{email:user.email,password:user.password},{},{...env(),DB:racingDb});
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{
      expect(await Promise.race([barrier.then(()=>true),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),5000)})])).toBe(true);
      const token=await recoveryToken(user.email);
      const duplicate=await recoveryToken(user.email);
      expect(duplicate).toBe(token);
      const results=await Promise.all([post('reset-password',{token,newPassword:'synthetic-new-strong-password-2'}),post('reset-password',{token,newPassword:'synthetic-new-strong-password-2'})]);
      expect(results.map(r=>r.status).sort()).toEqual([200,401]);
      expect((await db.prepare("SELECT state FROM auth_recovery_grant WHERE user_id=(SELECT id FROM user WHERE email=?)").bind(user.email).first())?.state).toBe('consumed');
      if(oldCookie)expect((await get('session',{Cookie:oldCookie})).status).toBe(401);
    }finally{if(timer)clearTimeout(timer);resume()}
    const stale=await pending;
    expect(stale.status).toBe(401);
    expect(stale.headers.getSetCookie()).toHaveLength(0);
    expect((await db.prepare('SELECT count(*) AS n FROM session').first())?.n).toBe(0);
  });
  it('rejects replay, expired and unbound credential updates; fresh password works',async()=>{
    await db.prepare('DELETE FROM "rateLimit"').run();
    const newPassword='synthetic-new-strong-password-2';
    expect((await post('sign-in/email',{email:user.email,password:user.password})).status).toBe(401);
    expect((await post('sign-in/email',{email:user.email,password:newPassword})).status).toBe(200);
    const token=await recoveryToken(user.email);
    expect((await post('reset-password',{token,newPassword:'synthetic-next-password-3'},{Origin:'https://foreign.invalid'})).status).toBe(403);
    const expired=Date.now()-1000;
    await db.prepare("UPDATE auth_recovery_grant SET expires_at=?").bind(expired).run();
    expect((await post('reset-password',{token,newPassword:'synthetic-next-password-3'})).status).toBe(401);
    const fresh=await recoveryToken(user.email);
    expect(fresh).not.toBe(token);
    expect((await post('reset-password',{token,newPassword:'synthetic-next-password-3'})).status).toBe(401);
    await expect(db.prepare("UPDATE account SET password='fake' WHERE providerId='credential'").run()).rejects.toThrow();
    const r=await post('reset-password',{token:fresh,newPassword:'synthetic-next-password-3'});
    expect(r.status).toBe(200);
    expect((await post('reset-password',{token:fresh,newPassword:'synthetic-other-password-4'})).status).toBe(401);
  });
  it('denies delayed password writes from a superseded claim even after a fresh reset commits',async()=>{
    await db.prepare('DELETE FROM "rateLimit"').run();
    const staleToken=await recoveryToken(user.email);
    let reached:()=>void=()=>{},resume:()=>void=()=>{};
    const barrier=new Promise<void>(resolve=>{reached=resolve});
    const gate=new Promise<void>(resolve=>{resume=resolve});
    let stopped=false;
    function wrap(stmt:D1PreparedStatement,sql:string):D1PreparedStatement{
      return new Proxy(stmt,{get(target,key){
        if(key==='bind')return (...args:unknown[])=>wrap(target.bind(...args),sql);
        const value=Reflect.get(target,key);
        if(typeof value!=='function')return value;
        if(key==='all'||key==='run'||key==='first'||key==='raw')return async(...args:unknown[])=>{
          if(!stopped&&/^update ["`]?account\b/i.test(sql)&&sql.includes('recovery_operation_id')){stopped=true;reached();await gate}
          return Reflect.apply(value,target,args);
        };
        return value.bind(target);
      }});
    }
    const delayedDb=new Proxy(db,{get(target,key){
      if(key==='prepare')return (sql:string)=>wrap(target.prepare(sql),sql);
      const value=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;
    }});
    const stale=post('reset-password',{token:staleToken,newPassword:'synthetic-stale-password-5'},{},{...env(),DB:delayedDb});
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{
      expect(await Promise.race([barrier.then(()=>true),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),5000)})])).toBe(true);
      await db.prepare('UPDATE auth_recovery_grant SET expires_at=?').bind(Date.now()-1000).run();
      const newToken=await recoveryToken(user.email);
      expect(newToken).not.toBe(staleToken);
      expect((await post('reset-password',{token:newToken,newPassword:'synthetic-current-password-6'})).status).toBe(200);
    }finally{if(timer)clearTimeout(timer);resume()}
    expect((await stale).status).not.toBe(200);
    expect((await post('sign-in/email',{email:user.email,password:'synthetic-stale-password-5'})).status).toBe(401);
    expect((await post('sign-in/email',{email:user.email,password:'synthetic-current-password-6'})).status).toBe(200);
  });
  it('returns identical recovery acceptance without mailing absent or unverified accounts',async()=>{
    await db.prepare('DELETE FROM "rateLimit"').run();
    const unverified={...user,email:'unverified@example.invalid'};
    expect((await post('sign-up/email',unverified)).status).toBe(202);
    for(const email of ['absent@example.invalid',unverified.email]){
      const result=await post('request-password-reset',{email});
      expect(result.status).toBe(202);expect(await result.json()).toEqual({accepted:true});
      expect((await db.prepare("SELECT count(*) AS n FROM auth_local_mail WHERE purpose='reset_password' AND recipient=?").bind(email).first())?.n).toBe(0);
    }
  });
  it('keeps existing credentials and sessions on a rejected terminal write; claimed grant cannot replay',async()=>{
    await db.prepare('DELETE FROM "rateLimit"').run();
    const login=await post('sign-in/email',{email:user.email,password:'synthetic-current-password-6'});
    expect(login.status).toBe(200);
    const cookie=login.headers.getSetCookie().find(value=>value.includes('session_token='))?.split(';')[0];
    if(!cookie)throw Error('Session cookie missing');
    const token=await recoveryToken(user.email);
    await db.prepare("CREATE TRIGGER fixture_reject_write AFTER UPDATE OF password ON account BEGIN SELECT RAISE(ABORT,'synthetic rejected write'); END").run();
    const errorLog=vi.spyOn(console,'error').mockImplementation(()=>{});
    try{
      const rejected=await post('reset-password',{token,newPassword:'synthetic-rejected-password-7'});
      expect(rejected.status).toBe(503);
      expect(errorLog.mock.calls).toHaveLength(1);
      const args=errorLog.mock.calls[0]??[];
      expect(args).toHaveLength(1);
      expect(typeof args[0]).toBe('string');
      expect(JSON.parse(String(args[0]))).toMatchObject({event:'api.failure',route:'auth',status:503,requestId:rejected.headers.get('x-request-id')});
      expect(String(args[0])).not.toContain('synthetic rejected write');
      expect((await get('session',{Cookie:cookie})).status).toBe(200);
      expect((await db.prepare("SELECT state FROM auth_recovery_grant WHERE user_id=(SELECT id FROM user WHERE email=?)").bind(user.email).first())?.state).toBe('claimed');
    }finally{errorLog.mockRestore();await db.prepare('DROP TRIGGER fixture_reject_write').run()}
    expect((await post('reset-password',{token,newPassword:'synthetic-rejected-password-7'})).status).toBe(401);
    expect((await post('sign-in/email',{email:user.email,password:'synthetic-current-password-6'})).status).toBe(200);
  });
  it('reconciles a lost provider response only after the exact terminal password write',async()=>{
    await db.prepare('DELETE FROM "rateLimit"').run();
    await db.prepare('UPDATE auth_recovery_grant SET expires_at=?').bind(Date.now()-1000).run();
    const token=await recoveryToken(user.email);
    let interrupted=false;
    function wrap(stmt:D1PreparedStatement,sql:string):D1PreparedStatement{
      return new Proxy(stmt,{get(target,key){
        if(key==='bind')return (...args:unknown[])=>wrap(target.bind(...args),sql);
        const value=Reflect.get(target,key);
        if(typeof value!=='function')return value;
        if(key==='all'||key==='run'||key==='first'||key==='raw')return async(...args:unknown[])=>{
          const result=await Reflect.apply(value,target,args);
          if(!interrupted&&/^update ["`]?account\b/i.test(sql)&&sql.includes('recovery_operation_id')){interrupted=true;throw Error('synthetic lost response')}
          return result;
        };
        return value.bind(target);
      }});
    }
    const uncertainDb=new Proxy(db,{get(target,key){
      if(key==='prepare')return (sql:string)=>wrap(target.prepare(sql),sql);
      const value=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;
    }});
    expect((await post('reset-password',{token,newPassword:'synthetic-reconciled-password-8'},{},{...env(),DB:uncertainDb})).status).toBe(200);
    expect(interrupted).toBe(true);
    expect((await post('reset-password',{token,newPassword:'synthetic-replay-password-9'})).status).toBe(401);
    expect((await post('sign-in/email',{email:user.email,password:'synthetic-reconciled-password-8'})).status).toBe(200);
  });
  it('allows one explicit verified local administrator and denies absent, ordinary and expired sessions',async()=>{
    await db.prepare('DELETE FROM "rateLimit"').run();
    expect((await get('admin')).status).toBe(401);
    expect((await post('admin',{email:user.email,role:'administrator'})).status).toBe(405);
    expect((await post('bootstrap-admin',{email:user.email})).status).toBe(404);
    expect((await db.prepare(bootstrapQuery('absent@example.invalid')).all()).results).toHaveLength(0);
    expect((await db.prepare(bootstrapQuery('unverified@example.invalid')).all()).results).toHaveLength(0);
    const injected="synthetic@example.invalid'OR'1'='1";
    expect((await db.prepare(bootstrapQuery(injected)).all()).results).toHaveLength(0);
    const second={name:'Other verified',email:'other-admin@example.invalid',password:user.password};
    expect((await post('sign-up/email',second)).status).toBe(202);
    const mail=await db.prepare("SELECT url FROM auth_local_mail WHERE recipient=? AND purpose='verify_email'").bind(second.email).first<{url:string}>();
    if(!mail)throw Error('Email missing');
    expect([200,303]).toContain((await app.request(mail.url,{},env())).status);
    const users=[{email:user.email,password:'synthetic-reconciled-password-8'},{email:second.email,password:second.password}];
    const cookies:string[]=[],ids:string[]=[];
    for(const account of users){
      const login=await post('sign-in/email',account);expect(login.status).toBe(200);
      const cookie=login.headers.getSetCookie().find(value=>value.includes('session_token='))?.split(';')[0];
      if(!cookie)throw Error('Session cookie missing');
      cookies.push(cookie);ids.push(authIdentityResponseSchema.parse(await login.json()).user.id);
      expect((await get('admin',{Cookie:cookie})).status).toBe(403);
    }
    const results=await Promise.all(users.map(account=>db.prepare(bootstrapQuery(account.email)).all()));
    expect(results.map(r=>r.results.length).sort()).toEqual([0,1]);
    const first=await db.prepare('SELECT user_id FROM app_first_administrator').first<{user_id:string}>();
    const winner=ids.indexOf(first?.user_id??'');expect(winner).toBeGreaterThanOrEqual(0);
    const loser=1-winner;
    const allowed=await get('admin',{Cookie:cookies[winner]??''});
    expect(allowed.status).toBe(200);expect(authAdminResponseSchema.parse(await allowed.json())).toEqual({authorized:true});
    expect((await get('admin',{Cookie:cookies[loser]??''})).status).toBe(403);
    expect((await db.prepare(bootstrapQuery(users[loser]?.email)).all()).results).toHaveLength(0);
    await expect(db.prepare('UPDATE app_first_administrator SET user_id=?').bind(ids[loser]).run()).rejects.toThrow();
    // Deliberately expire the winner's local synthetic sessions without deleting accounts.
    await db.prepare('UPDATE session SET expiresAt=? WHERE userId=?').bind(new Date(Date.now()-1000).toISOString(),ids[winner]).run();
    expect((await get('session',{Cookie:cookies[winner]??''})).status).toBe(401);
    expect((await get('admin',{Cookie:cookies[winner]??''})).status).toBe(401);
  });
  it('persists only the verified owner profile and account preferences with exact concurrent revision protection',async()=>{
    await db.prepare('DELETE FROM "rateLimit"').run();
    const path=origin+'/api/app/profile';
    const getProfile=(cookie:string)=>app.request(path,{headers:{Cookie:cookie}},env());
    const save=(cookie:string,body:unknown,headers:Record<string,string>={})=>app.request(path,{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)},env());
    async function loginCookie(email:string,password:string){
      const result=await post('sign-in/email',{email,password});expect(result.status).toBe(200);
      const cookie=result.headers.getSetCookie().find(value=>value.includes('session_token='))?.split(';')[0];
      if(!cookie)throw Error('Missing local session cookie');return cookie;
    }
    const owner=await loginCookie(user.email,'synthetic-reconciled-password-8');
    const other=await loginCookie('other-admin@example.invalid',user.password);
    expect((await getProfile('')).status).toBe(401);
    const initial=profileSchema.parse(await (await getProfile(owner)).json());
    expect(initial.preferences).toBeNull();expect(initial.revision).toBe(0);
    const otherInitial=profileSchema.parse(await (await getProfile(other)).json());
    const a={name:'Synthetic renamed A',locale:'uk',theme:'dark',expectedRevision:0};
    const b={...a,name:'Synthetic renamed B',theme:'system'};
    expect((await save(owner,{...a,userId:otherInitial.user.id})).status).toBe(400);
    expect((await save(owner,{...a,email:'stolen@example.invalid',role:'administrator'})).status).toBe(400);
    expect((await save(owner,a,{Origin:'https://foreign.invalid'})).status).toBe(403);
    const results=await Promise.all([save(owner,a),save(owner,b)]);
    expect(results.map(result=>result.status).sort()).toEqual([200,409]);
    const winner=profileSchema.parse(await (results.find(result=>result.ok)?.json()??null));
    expect(winner.revision).toBe(1);expect(winner.user.email).toBe(user.email);expect(winner.preferences?.locale).toBe('uk');
    expect(profileSchema.parse(await (await getProfile(other)).json())).toEqual(otherInitial);
    expect((await save(owner,a)).status).toBe(409);
    expect((await post('sign-out',{}, {Cookie:owner})).status).toBe(200);
    expect((await save(owner,{...b,expectedRevision:1})).status).toBe(401);
    const again=await loginCookie(user.email,'synthetic-reconciled-password-8');
    expect(profileSchema.parse(await (await getProfile(again)).json())).toEqual(winner);
    const summary=await app.request(origin+'/api/app/summary',{headers:{Cookie:again}},env());
    expect(workspaceSummarySchema.parse(await summary.json()).preferences).toEqual(winner.preferences);
  });
  it('enforces scoped authorization, exact role changes, immutable audit and concurrent suspension',async()=>{
    await db.prepare('DELETE FROM "rateLimit"').run();
    const list=(cookie:string,query='')=>app.request(origin+'/api/app/admin/users'+query,{headers:{Cookie:cookie}},env());
    const change=(cookie:string,body:unknown,headers:Record<string,string>={})=>app.request(origin+'/api/app/admin/access',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)},env());
    const identity=async(email:string,password:string)=>{
      const login=await post('sign-in/email',{email,password});
      expect(login.status).toBe(200);
      const cookie=login.headers.getSetCookie().find(value=>value.includes('session_token='))?.split(';')[0];
      if(!cookie)throw Error('Missing test cookie');
      return {cookie,user:authIdentityResponseSchema.parse(await login.json()).user,email,password};
    };
    const identities=await Promise.all([identity(user.email,'synthetic-reconciled-password-8'),identity('other-admin@example.invalid',user.password)]);
    const grant=await db.prepare('SELECT user_id FROM app_first_administrator').first<{user_id:string}>();
    const admin=identities.find(identity=>identity.user.id===grant?.user_id)!;
    const member=identities.find(identity=>identity.user.id!==grant?.user_id)!;
    expect((await list('')).status).toBe(401);
    expect((await list(member.cookie)).status).toBe(403);
    expect((await list(admin.cookie,'?cursor=a&cursor=b')).status).toBe(400);
    const page=adminUserPageSchema.parse(await (await list(admin.cookie)).json());
    const target=page.users.find(entry=>entry.id===member.user.id)!;
    const own=page.users.find(entry=>entry.id===admin.user.id)!;
    expect(target.role).toBe('member');expect(own.role).toBe('admin');
    const workspace=(cookie:string)=>app.request(origin+'/api/app/summary',{headers:{Cookie:cookie}},env());
    expect(workspaceSummarySchema.parse(await (await workspace(admin.cookie)).json()).canAdmin).toBe(true);
    expect(workspaceSummarySchema.parse(await (await workspace(member.cookie)).json()).canAdmin).toBe(false);
    const update={userId:target.id,role:'admin',state:'active',expectedRevision:target.revision,operationId:randomUUID()};
    expect((await change(member.cookie,update)).status).toBe(403);
    expect((await change(admin.cookie,{...update,userId:own.id,expectedRevision:own.revision,role:'member'})).status).toBe(403);
    expect((await change(admin.cookie,{...update,actorId:member.user.id})).status).toBe(400);
    expect((await change(admin.cookie,update,{Origin:'https://foreign.invalid'})).status).toBe(403);
    const rival={...update,operationId:randomUUID()};
    const updates=await Promise.all([change(admin.cookie,update),change(admin.cookie,rival)]);
    expect(updates.map(r=>r.status).sort()).toEqual([200,409]);
    const promoted=adminUserSchema.parse(await updates.find(r=>r.ok)?.json());expect(promoted.role).toBe('admin');
    const winningInput=updates[0].ok?update:rival;
    expect(adminUserSchema.parse(await (await change(admin.cookie,winningInput)).json())).toEqual(promoted);
    expect((await change(admin.cookie,{...winningInput,state:'suspended'})).status).toBe(409);
    expect((await get('admin',{Cookie:member.cookie})).status).toBe(200);
    expect((await db.prepare('SELECT count(*) AS n FROM app_access_audit WHERE target_user_id=?').bind(member.user.id).first())?.n).toBe(1);
    // Force audit failure: the role/state transition and session revocation must roll back.
    await db.prepare(`CREATE TRIGGER synthetic_audit_failure BEFORE INSERT ON app_access_audit
      WHEN NEW.next_state='suspended' BEGIN SELECT RAISE(ABORT,'synthetic audit failure'); END`).run();
    const suspend={userId:member.user.id,role:'admin',state:'suspended',expectedRevision:promoted.revision,operationId:randomUUID()};
    try{
      expect((await change(admin.cookie,suspend)).status).toBe(503);
      expect((await get('admin',{Cookie:member.cookie})).status).toBe(200);
      expect((await db.prepare('SELECT state FROM app_account_access WHERE user_id=?').bind(member.user.id).first())?.state).toBe('active');
    }finally{await db.prepare('DROP TRIGGER synthetic_audit_failure').run()}
    const competing={userId:admin.user.id,role:'admin',state:'suspended',expectedRevision:own.revision,operationId:randomUUID()};
    const decisions=await Promise.all([change(admin.cookie,suspend),change(member.cookie,competing)]);
    expect(decisions.filter(r=>r.status===200)).toHaveLength(1);
    expect(decisions.every(r=>[200,401,403,409].includes(r.status))).toBe(true);
    const winner=decisions[0].ok?admin:member;
    const loser=decisions[0].ok?member:admin;
    expect((await get('session',{Cookie:loser.cookie})).status).toBe(401);
    expect((await app.request(origin+'/api/app/profile',{headers:{Cookie:loser.cookie}},env())).status).toBe(401);
    expect((await list(loser.cookie)).status).toBe(401);
    expect((await get('admin',{Cookie:winner.cookie})).status).toBe(200);
    expect((await db.prepare("SELECT count(*) AS n FROM app_account_access WHERE role='admin' AND state='active'").first())?.n).toBe(1);
    expect((await db.prepare('SELECT count(*) AS n FROM session WHERE userId=?').bind(loser.user.id).first())?.n).toBe(0);
    await db.prepare('DELETE FROM "rateLimit"').run();
    expect((await post('sign-in/email',{email:loser.email,password:loser.password})).status).toBe(401);
    await expect(db.prepare("UPDATE app_access_audit SET next_state='active' WHERE target_user_id=?").bind(loser.user.id).run()).rejects.toThrow();
    expect((await db.prepare('SELECT state FROM app_account_access WHERE user_id=?').bind(loser.user.id).first())?.state).toBe('suspended');
    const last=await db.prepare('SELECT revision FROM app_account_access WHERE user_id=?').bind(winner.user.id).first<{revision:number}>();
    expect((await change(winner.cookie,{userId:winner.user.id,role:'member',state:'active',expectedRevision:last?.revision,operationId:randomUUID()})).status).toBe(403);
  });
  it('fences a paused login across suspension and reactivation even if active again',async()=>{
    await db.prepare('DELETE FROM "rateLimit"').run();
    const active=await db.prepare(`SELECT u.id,u.email,a.revision FROM "user" u JOIN app_account_access a ON a.user_id=u.id
      WHERE a.role='admin' AND a.state='active'`).first<{id:string;email:string;revision:number}>();
    const target=await db.prepare(`SELECT u.id,u.email,a.revision FROM "user" u JOIN app_account_access a ON a.user_id=u.id
      WHERE a.role='admin' AND a.state='suspended'`).first<{id:string;email:string;revision:number}>();
    if(!active||!target)throw Error('Synthetic fixture missing');
    const password=(email:string)=>email===user.email?'synthetic-reconciled-password-8':user.password;
    const login=await post('sign-in/email',{email:active.email,password:password(active.email)});expect(login.status).toBe(200);
    const cookie=login.headers.getSetCookie().find(value=>value.includes('session_token='))?.split(';')[0]??'';
    const change=(state:string,revision:number)=>app.request(origin+'/api/app/admin/access',{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({userId:target.id,role:'member',state,expectedRevision:revision,operationId:randomUUID()})},env());
    expect((await change('active',target.revision)).status).toBe(200);
    const {racingDb,barrier,resume}=pauseSessionInsert(db);
    const pending=post('sign-in/email',{email:target.email,password:password(target.email)},{},{...env(),DB:racingDb});
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{
      expect(await Promise.race([barrier.then(()=>true),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),5000)})])).toBe(true);
      expect((await change('suspended',target.revision+1)).status).toBe(200);
      expect((await change('active',target.revision+2)).status).toBe(200);
    }finally{if(timer)clearTimeout(timer);resume()}
    const stale=await pending;
    expect(stale.status).toBe(401);expect(stale.headers.getSetCookie()).toHaveLength(0);
    expect((await db.prepare('SELECT count(*) AS n FROM session WHERE userId=?').bind(target.id).first())?.n).toBe(0);
    await db.prepare('DELETE FROM "rateLimit"').run();
    expect((await post('sign-in/email',{email:target.email,password:password(target.email)})).status).toBe(200);
  });
  it('queries a bounded scoped directory with stable sort ties, literal search and filters',async()=>{
    await db.prepare('DELETE FROM "rateLimit"').run();
    const admin=await db.prepare(`SELECT u.id,u.email FROM "user" u JOIN app_account_access a ON a.user_id=u.id
      WHERE a.role='admin' AND a.state='active'`).first<{id:string;email:string}>();
    const member=await db.prepare(`SELECT u.id,u.email FROM "user" u JOIN app_account_access a ON a.user_id=u.id
      WHERE a.role='member' AND a.state='active' AND u.email IN (?,?)`).bind(user.email,'other-admin@example.invalid').first<{id:string;email:string}>();
    if(!admin||!member)throw Error('Missing local synthetic identities');
    const login=async(email:string)=>{
      const password=email===user.email?'synthetic-reconciled-password-8':user.password;
      const response=await post('sign-in/email',{email,password});expect(response.status).toBe(200);
      return response.headers.getSetCookie().find(value=>value.includes('session_token='))?.split(';')[0]??'';
    };
    const adminCookie=await login(admin.email),memberCookie=await login(member.email);
    const query=(cookie:string,input:unknown,headers:Record<string,string>={})=>app.request(origin+'/api/app/admin/users/query',{
      method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie,...headers},body:JSON.stringify(input)},env());
    const time=new Date().toISOString();
    // Deliberately tied sort key, ASCII case variants, literal wildcard and non-ASCII name.
    for(let index=0;index<30;index++){
      const id='directory-'+String(index).padStart(2,'0');
      await db.prepare('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?,?,?,?,?,?)')
        .bind(id,'Directory tie',id+'@example.invalid',1,time,time).run();
    }
    await db.prepare('INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?,?,?,?,?,?)')
      .bind('directory-literal','Literal %_ Україна','directory-literal@example.invalid',1,time,time).run();
    const input={...defaultDirectoryQuery,search:'DIRECTORY TIE',sort:'name',role:'member',state:'active'};
    expect((await query('',input)).status).toBe(401);
    expect((await query(memberCookie,input)).status).toBe(403);
    expect((await query(adminCookie,{...input,sort:'u.name DESC; DROP TABLE user'})).status).toBe(400);
    expect((await query(adminCookie,input,{Origin:'https://foreign.invalid'})).status).toBe(403);
    const first=adminUserPageSchema.parse(await (await query(adminCookie,input)).json());
    expect(first.users).toHaveLength(25);expect(first.nextCursor).toBe('directory-24');
    expect(first.users[0]?.id).toBe('directory-00');
    const second=adminUserPageSchema.parse(await (await query(adminCookie,{...input,cursor:first.nextCursor})).json());
    expect(second.users.map(entry=>entry.id)).toEqual(['directory-25','directory-26','directory-27','directory-28','directory-29']);
    expect(second.nextCursor).toBeNull();
    const reverse=adminUserPageSchema.parse(await (await query(adminCookie,{...input,direction:'desc'})).json());
    expect(reverse.users[0]?.id).toBe('directory-29');
    expect(reverse.nextCursor).toBe('directory-05');
    const emailOrder=adminUserPageSchema.parse(await (await query(adminCookie,{...input,sort:'email'})).json());
    expect(emailOrder.users[0]?.id).toBe('directory-00');
    const literal=adminUserPageSchema.parse(await (await query(adminCookie,{...defaultDirectoryQuery,search:'%_ Україна'})).json());
    expect(literal.users.map(entry=>entry.id)).toEqual(['directory-literal']);
    const filtered=adminUserPageSchema.parse(await (await query(adminCookie,{...input,role:'admin'})).json());
    expect(filtered.users).toHaveLength(0);
    const suspended=adminUserPageSchema.parse(await (await query(adminCookie,{...input,state:'suspended'})).json());
    expect(suspended.users).toHaveLength(0);
    expect((await query(adminCookie,{...input,cursor:'unknown-directory-id'})).status).toBe(409);
    const audit=(cookie:string,queryString='',headers:Record<string,string>={})=>app.request(origin+'/api/app/admin/audit'+queryString,{headers:{Cookie:cookie,...headers}},env());
    expect((await audit('')).status).toBe(401);
    expect((await audit(memberCookie)).status).toBe(403);
    expect((await audit(adminCookie,'?cursor=x&cursor=y')).status).toBe(400);
    expect((await audit(adminCookie,'?cursor=')).status).toBe(400);
    expect((await audit(adminCookie,'?cursor=unknown')).status).toBe(409);
    expect((await audit(adminCookie,'',{Origin:'https://foreign.invalid'})).status).toBe(403);
    const future=Date.now()+10000;
    for(let index=0;index<30;index++){
      const id='audit-page-'+String(index).padStart(2,'0');
      await db.prepare("INSERT INTO app_access_audit(operation_id,actor_user_id,target_user_id,previous_role,next_role,previous_state,next_state,previous_revision,next_revision,occurred_at) VALUES(?,?,'directory-00','member','admin','active','active',?,?,?)")
        .bind(id,admin.id,index,index+1,future).run();
    }
    const auditReply=await audit(adminCookie);expect(auditReply.status).toBe(200);
    expect(auditReply.headers.get('cache-control')).toBe('no-store');
    const auditPage=adminAuditPageSchema.parse(await auditReply.json());
    expect(auditPage.items).toHaveLength(25);expect(auditPage.items[0]?.id).toBe('audit-page-29');
    expect(auditPage.nextCursor).toBe('audit-page-05');
    const auditNext=adminAuditPageSchema.parse(await (await audit(adminCookie,'?cursor='+auditPage.nextCursor)).json());
    expect(auditNext.items.slice(0,5).map(item=>item.id)).toEqual(['audit-page-04','audit-page-03','audit-page-02','audit-page-01','audit-page-00']);
    await post('sign-out',{}, {Cookie:adminCookie});
    expect((await query(adminCookie,input)).status).toBe(401);
    expect((await audit(adminCookie)).status).toBe(401);
  });
  it('throttles repeated sign-in failures in the persistent local D1 rate limiter even with spoofed header',async()=>{
    const statuses:number[]=[];
    for(let n=0;n<8;n++){
      const r=await post('sign-in/email',{email:'absent@example.invalid',password:'synthetic-strong-password-invalid'},{'X-Full-Saas-Local-Peer':'198.51.100.'+n});
      statuses.push(r.status);
      if(r.status===429)break;
    }
    expect(statuses).toContain(429);
    expect(statuses.every(x=>x===401||x===429)).toBe(true);
    expect((await db.prepare('SELECT count(*) AS n FROM "rateLimit"').first())?.n).toBeGreaterThan(0);
  });
});
