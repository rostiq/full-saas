import { afterAll,beforeAll,describe,expect,it } from 'vitest';
import { Miniflare } from 'miniflare';
import { randomBytes,randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { readFileSync } from 'node:fs';
import { createApp } from '../apps/api/src/app';
import { authIdentityResponseSchema } from '@full-saas/contracts';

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
beforeAll(async()=>{
  mf=new Miniflare({host:'127.0.0.1',port:0,cf:false,telemetry:{enabled:false},workers:[{config:{
    name:'local-auth',compatibilityDate:'2026-12-29',manifest:{mainModule:'index.js',modulesRoot:process.cwd(),modules:{
      'index.js':{type:'esm',contents:'export default {fetch(){return new Response("fixture")}}'},
    }},env:{DB:{type:'d1',id:randomUUID()}},
  }}]});
  db=await mf.getD1Database('DB','local-auth') as unknown as D1Database;
  for(const file of ['0001_init.sql','0002_auth.sql']){
    const source=readFileSync('apps/api/migrations/'+file,'utf8'),separator=source.includes('-- statement-breakpoint')?'-- statement-breakpoint':';';
    for(const stmt of source.split(separator).map(s=>s.trim()).filter(Boolean))await db.prepare(stmt).run();
  }
});
afterAll(async()=>{await mf?.dispose()});

describe('guarded local identity API using actual generated D1 migrations',()=>{
  it('fails closed outside explicit loopback configuration, blocks unknown routes and bad origin/role claims',async()=>{
    expect((await app.request(origin+path+'session')).status).toBe(503);
    expect((await app.request('https://foreign.invalid/api/auth/session',{},env())).status).toBe(503);
    expect((await get('session')).status).toBe(401);
    expect((await get('mailbox')).status).toBe(404);
    expect((await post('reset-password',{token:'synthetic',newPassword:user.password})).status).toBe(404);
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
    expect((await post('sign-out',{}, {Origin:'https://foreign.invalid',Cookie:sessionCookie})).status).toBe(403);
    const out=await post('sign-out',{}, {Cookie:sessionCookie});
    expect(out.status).toBe(200);expect(await out.json()).toEqual({signedOut:true});
    expect((await get('session',{Cookie:sessionCookie})).status).toBe(401);
    expect((await db.prepare('SELECT count(*) AS n FROM session').first())?.n).toBe(0);
  });
  it('invalidates sessions on password change and fences a login whose verified password predates the change',async()=>{
    // Synthetic fixture only: separate provider-client call pauses just before its session INSERT.
    await db.prepare('DELETE FROM "rateLimit"').run();
    const oldLogin=await post('sign-in/email',{email:user.email,password:user.password});
    expect(oldLogin.status).toBe(200);
    const oldCookie=oldLogin.headers.getSetCookie().find(value=>value.includes('session_token='))?.split(';')[0];
    expect(oldCookie).toBeDefined();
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
    const pending=post('sign-in/email',{email:user.email,password:user.password},{},{...env(),DB:racingDb});
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{
      expect(await Promise.race([barrier.then(()=>true),new Promise(resolve=>{timer=setTimeout(()=>resolve(false),5000)})])).toBe(true);
      const hashed=await hashPassword('synthetic-new-strong-password-2');
      await db.prepare('UPDATE account SET password=? WHERE providerId=? AND userId=(SELECT id FROM "user" WHERE email=?)').bind(hashed,'credential',user.email).run();
      if(oldCookie)expect((await get('session',{Cookie:oldCookie})).status).toBe(401);
    }finally{if(timer)clearTimeout(timer);resume()}
    const stale=await pending;
    expect(stale.status).toBe(401);
    expect(stale.headers.getSetCookie()).toHaveLength(0);
    expect((await db.prepare('SELECT count(*) AS n FROM session').first())?.n).toBe(0);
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
