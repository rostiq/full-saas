import assert from 'node:assert/strict';
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Miniflare } from 'miniflare';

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
  for(const file of ['0001_init.sql','0002_auth.sql']){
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
  const status=await mf.dispatchFetch(prefix+'session',{headers:{Cookie:cookie}});assert.equal(status.status,200);
  assert.equal((await status.json()).user.emailVerified,true);
  const out=await post('sign-out',{}, {Cookie:cookie});assert.equal(out.status,200);
  assert.equal((await mf.dispatchFetch(prefix+'session',{headers:{Cookie:cookie}})).status,401);
  console.log('Built Worker: local verification, real credential login, session and revocation passed.');
}finally{await mf.dispose()}
