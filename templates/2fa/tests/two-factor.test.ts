import { test,expect } from 'vitest';
import { Miniflare } from 'miniflare';
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync,readdirSync } from 'node:fs';
import { createApp } from '../apps/api/src/app';
import { bootstrapQuery } from '../scripts/local-admin-bootstrap-query.mjs';
import { base32 } from '@better-auth/utils/base32';
import { createOTP } from '@better-auth/utils/otp';

const origin='http://127.0.0.1:5173';
const email='factor-proof@example.invalid',password='synthetic-password-only-for-test';
async function fixture(){
  const mf=new Miniflare({host:'127.0.0.1',port:0,cf:false,telemetry:{enabled:false},workers:[{config:{name:'2fa-proof',compatibilityDate:'2026-12-29',manifest:{mainModule:'index.js',modulesRoot:process.cwd(),modules:{'index.js':{type:'esm',contents:'export default {fetch(){return new Response("fixture")}}'}}},env:{DB:{type:'d1',id:randomUUID()}}}}]});
  const db=await mf.getD1Database('DB','2fa-proof') as unknown as D1Database;
  for(const file of readdirSync('apps/api/migrations').filter(f=>f.endsWith('.sql')).sort()){
    const source=readFileSync('apps/api/migrations/'+file,'utf8');
    for(const sql of source.split(source.includes('-- statement-breakpoint')?'-- statement-breakpoint':';').map(x=>x.trim()).filter(Boolean))await db.prepare(sql).run();
  }
  const secret=randomBytes(32).toString('base64url'),app=createApp(async()=>true),env={DB:db,FULL_SAAS_AUTH_MODE:'local',BETTER_AUTH_SECRET:secret};
  const post=(path:string,data:unknown,cookie='')=>app.request(origin+'/api/auth/'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(data)},env);
  const get=(path:string,cookie='')=>app.request(origin+path,{headers:{Cookie:cookie}},env);
  const resetWindow=()=>db.prepare('DELETE FROM "rateLimit"').run();
  return {mf,db,app,env,post,get,resetWindow};
}
type Fixture=Awaited<ReturnType<typeof fixture>>;
function cookie(response:Response,name='better-auth.session_token'){
  return response.headers.getSetCookie().find(s=>s.split('=')[0]===name&&!s.includes('Max-Age=0'))?.split(';')[0]??'';
}
async function initialize(f:Fixture){
  expect((await f.post('sign-up/email',{name:'Factor Proof',email,password})).status).toBe(202);
  const mail=await f.db.prepare('SELECT url FROM auth_local_mail WHERE recipient=?').bind(email).first<{url:string}>();
  if(!mail)throw Error('missing synthetic mail');
  expect([200,303]).toContain((await f.app.request(mail.url,{},f.env)).status);
  expect((await f.db.prepare(bootstrapQuery(email)).all()).results).toHaveLength(1);
  const primary=await f.post('sign-in/email',{email,password});expect(primary.status).toBe(200);
  expect(cookie(primary)).not.toBe('');
  return cookie(primary);
}
async function freshChallenge(f:Fixture,credentialPassword=password){
  // Independent synthetic scenarios begin with a fresh persistent limiter
  // window; the ordinary auth integration tests prove the actual limiter.
  await f.resetWindow();
  const primary=await f.post('sign-in/email',{email,password:credentialPassword});
  expect(primary.status).toBe(200);expect(await primary.json()).toEqual({requiresTwoFactor:true});
  expect(cookie(primary)).toBe('');
  const challenge=cookie(primary,'better-auth.two_factor');expect(challenge).not.toBe('');
  expect((await f.get('/api/auth/session',challenge)).status).toBe(401);
  expect((await f.get('/api/app/summary',challenge)).status).toBe(401);
  return challenge;
}
function pauseFactorInsert(db:D1Database){
  let reached:()=>void=()=>{},resume:()=>void=()=>{};
  const barrier=new Promise<void>(resolve=>{reached=resolve}),gate=new Promise<void>(resolve=>{resume=resolve});
  let paused=false;
  function wrap(statement:D1PreparedStatement,sql:string):D1PreparedStatement{
    return new Proxy(statement,{get(target,key){
      if(key==='bind')return (...args:unknown[])=>wrap(target.bind(...args),sql);
      const value=Reflect.get(target,key);
      if(typeof value!=='function')return value;
      if(key==='all'||key==='run'||key==='first'||key==='raw')return async(...args:unknown[])=>{
        if(!paused&&/^insert into ["`]?twoFactor\b/i.test(sql)){paused=true;reached();await gate}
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
async function proveExclusiveSetup(f:Fixture,session:string){
  const paused=pauseFactorInsert(f.db);
  const first=f.app.request(origin+'/api/auth/2fa/setup',{method:'POST',headers:{Origin:origin,Cookie:session,'Content-Type':'application/json'},body:JSON.stringify({password})},{...f.env,DB:paused.racingDb});
  try{
    await Promise.race([paused.barrier,first.then(()=>{throw Error('provider completed before synthetic barrier')})]);
    expect((await f.post('2fa/setup',{password},session)).status).toBe(409);
    expect((await f.post('2fa/confirm',{code:'000000'},session)).status).toBe(409);
  }finally{paused.resume()}
  return first;
}
async function enroll(f:Fixture,session:string){
  expect((await f.post('2fa/setup',{password})).status).toBe(401);
  expect((await f.post('two-factor/enable',{password},session)).status).toBe(404);
  expect((await f.post('2fa/setup',{password:'synthetic-incorrect-password'},session)).status).toBe(401);
  const setup=await proveExclusiveSetup(f,session);expect(setup.status).toBe(200);
  const {totpURI,backupCodes}=await setup.json() as {totpURI:string;backupCodes:string[]};
  const seed=new URL(totpURI).searchParams.get('secret');if(!seed)throw Error('missing synthetic enrollment seed');
  const otp=createOTP(base32.decode(seed));
  const step=Math.floor(Date.now()/30000),code=await otp.hotp(step),next=await otp.hotp(step+1);
  expect((await f.db.prepare('SELECT twoFactorEnabled FROM "user" WHERE email=?').bind(email).first())?.twoFactorEnabled).toBe(0);
  await expect(f.db.prepare('UPDATE "user" SET twoFactorEnabled=1 WHERE email=?').bind(email).run()).rejects.toThrow();
  const confirmed=await f.post('2fa/confirm',{code},session);expect(confirmed.status).toBe(200);
  const currentSession=cookie(confirmed);expect(currentSession).not.toBe('');
  expect((await f.get('/api/auth/session',currentSession)).status).toBe(200);
  expect((await f.get('/api/auth/session',session)).status).toBe(401);
  expect((await f.db.prepare('SELECT twoFactorEnabled FROM "user" WHERE email=?').bind(email).first())?.twoFactorEnabled).toBe(1);
  const stored=await f.db.prepare('SELECT secret,backupCodes,verified FROM "twoFactor"').first<{secret:string;backupCodes:string;verified:number}>();
  expect(stored?.verified).toBe(1);expect(stored?.secret).not.toContain(seed);expect(stored?.backupCodes).not.toContain(backupCodes[0]);
  return {otp,code,next,backup:backupCodes[0]!,currentSession};
}
test('actual Hono/D1 two-factor enrollment, replay and one-use backup proof',async()=>{
  const f=await fixture();
  try{
    const session=await initialize(f),factor=await enroll(f,session);
    expect((await f.post('sign-out',{},factor.currentSession)).status).toBe(200);
    const first=await freshChallenge(f);
    const replay=await f.post('2fa/verify',{method:'totp',code:factor.code},first);expect(replay.status).toBe(401);
    const challenge=await freshChallenge(f);
    const login=await f.post('2fa/verify',{method:'totp',code:factor.next},challenge);expect(login.status).toBe(200);
    const active=cookie(login);expect(active).not.toBe('');expect(await login.json()).not.toHaveProperty('token');
    expect((await f.get('/api/app/summary',active)).status).toBe(200);
    expect((await f.post('2fa/verify',{method:'totp',code:factor.next},challenge)).status).toBe(401);
    expect((await f.post('sign-out',{},active)).status).toBe(200);
    const second=await freshChallenge(f);
    expect((await f.post('2fa/verify',{method:'totp',code:factor.next},second)).status).toBe(401);
    const backupChallenge=await freshChallenge(f);
    const backup=await f.post('2fa/verify',{method:'backup',code:factor.backup},backupChallenge);expect(backup.status).toBe(200);
    const backupCookie=cookie(backup);expect(backupCookie).not.toBe('');
    expect((await f.post('sign-out',{},backupCookie)).status).toBe(200);
    const reused=await freshChallenge(f);
    expect((await f.post('2fa/verify',{method:'backup',code:factor.backup},reused)).status).toBe(401);
  }finally{await f.mf.dispose()}
},30000);

test('stale and expired challenges fail closed; disabling requires password and a distinct authenticator proof',async()=>{
  const f=await fixture();
  try{
    const session=await initialize(f),factor=await enroll(f,session);
    expect((await f.post('2fa/disable',{password,code:factor.code},factor.currentSession)).status).toBe(401);
    // A pending challenge cannot survive a successful password recovery.
    const expired=await freshChallenge(f);
    await f.db.prepare('UPDATE app_two_factor_challenge SET expires_at=?').bind(Date.now()-10).run();
    expect((await f.post('2fa/verify',{method:'backup',code:factor.backup},expired)).status).toBe(401);
    const stale=await freshChallenge(f);
    const newPassword='synthetic-recovered-factor-password';
    expect((await f.post('request-password-reset',{email})).status).toBe(202);
    const mail=await f.db.prepare("SELECT url FROM auth_local_mail WHERE recipient=? AND purpose='reset_password' ORDER BY created_at DESC LIMIT 1").bind(email).first<{url:string}>();
    if(!mail)throw Error('missing synthetic recovery mail');
    const token=new URLSearchParams(new URL(mail.url).hash.slice(1)).get('reset');if(!token)throw Error('missing synthetic recovery grant');
    expect((await f.post('reset-password',{token,newPassword})).status).toBe(200);
    expect((await f.post('2fa/verify',{method:'backup',code:factor.backup},stale)).status).toBe(401);
    expect((await f.get('/api/auth/session',factor.currentSession)).status).toBe(401);
    const next=await freshChallenge(f,newPassword);
    const login=await f.post('2fa/verify',{method:'backup',code:factor.backup},next);expect(login.status).toBe(200);
    const active=cookie(login);expect(active).not.toBe('');
    // Use a different still-valid authenticator step after backup login.
    const step=Math.floor(Date.now()/30000),possibilities=await Promise.all([step-1,step,step+1].map(value=>factor.otp.hotp(value)));
    const unused=possibilities.find(value=>value!==factor.code);if(!unused)throw Error('no synthetic new authenticator proof');
    expect((await f.post('2fa/disable',{password:newPassword,code:unused},active)).status).toBe(200);
    expect((await f.get('/api/auth/session',active)).status).toBe(401);
    expect((await f.db.prepare('SELECT count(*) AS n FROM "twoFactor"').first())?.n).toBe(0);
    await f.resetWindow();
    const ordinary=await f.post('sign-in/email',{email,password:newPassword});expect(ordinary.status).toBe(200);expect(cookie(ordinary)).not.toBe('');
  }finally{await f.mf.dispose()}
},30000);
