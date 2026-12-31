import { test,expect } from 'vitest';
import { Miniflare } from 'miniflare';
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync,readdirSync } from 'node:fs';
import { createApp } from '../apps/api/src/app';
import { emailConfig } from '../scripts/email-config.mjs';
import { deliverMail,inspectMail,listMail,readReceipt } from '../scripts/email-delivery.mjs';
import { mailPayload,sendMail } from '../scripts/email-provider.mjs';

const origin='http://127.0.0.1:5173';
const recipient='dev-inbox@example.invalid',password='synthetic-delivery-password';
const config={recipient,from:'sender@example.invalid',key:'re_'+'synthetic-fixture-only'};
async function fixture(){
  const mf=new Miniflare({host:'127.0.0.1',port:0,cf:false,telemetry:{enabled:false},workers:[{config:{name:'mail-proof',compatibilityDate:'2026-12-29',manifest:{mainModule:'index.js',modulesRoot:process.cwd(),modules:{'index.js':{type:'esm',contents:'export default {fetch(){return new Response("fixture")}}'}}},env:{DB:{type:'d1',id:randomUUID()}}}}]});
  const db=await mf.getD1Database('DB','mail-proof') as unknown as D1Database;
  for(const file of readdirSync('apps/api/migrations').filter(f=>f.endsWith('.sql')).sort()){
    const source=readFileSync('apps/api/migrations/'+file,'utf8');
    for(const sql of source.split(source.includes('-- statement-breakpoint')?'-- statement-breakpoint':';').map(x=>x.trim()).filter(Boolean))await db.prepare(sql).run();
  }
  const app=createApp(async()=>true),env={DB:db,FULL_SAAS_AUTH_MODE:'local',BETTER_AUTH_SECRET:randomBytes(32).toString('base64url')};
  const post=(route:string,body:unknown)=>app.request(origin+'/api/auth/'+route,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)},env);
  const query=async(sql:string)=>(await db.prepare(sql).all()).results;
  async function signup(email=recipient){
    expect((await post('sign-up/email',{email,password,name:'Synthetic Inbox'})).status).toBe(202);
    const row=await db.prepare("SELECT id,recipient,purpose,url,expires_at FROM auth_local_mail WHERE recipient=? AND purpose='verify_email'").bind(email).first<{id:string;recipient:string;purpose:string;url:string;expires_at:number}>();
    if(!row)throw Error('Missing synthetic verification mail');
    return row;
  }
  return {mf,db,app,env,post,query,signup};
}
test('provider configuration and public HTTP transport are explicit and fail closed',async()=>{
  expect(emailConfig({},true)).toBeNull();
  expect(emailConfig({FULL_SAAS_EMAIL_MODE:'resend-local',FULL_SAAS_EMAIL_FROM:config.from,FULL_SAAS_EMAIL_RECIPIENT:config.recipient},true)).toBeNull();
  expect(emailConfig({FULL_SAAS_EMAIL_MODE:'resend-local',FULL_SAAS_EMAIL_FROM:config.from,FULL_SAAS_EMAIL_RECIPIENT:config.recipient},false)?.key).toBeNull();
  const id=randomUUID(),payload={from:config.from,to:[recipient],subject:'Synthetic',text:'Synthetic only'};
  const calls:RequestInit[]=[];
  const transport=async(url:string,init:RequestInit)=>{expect(url).toBe('https://api.resend.com/emails');calls.push(init);return new Response(JSON.stringify({id:randomUUID()}),{status:200})};
  expect((await sendMail(payload,{...config,key:null},id,transport)).state).toBe('rejected');
  expect((await sendMail({...payload,to:['other@example.invalid']},config,id,transport)).state).toBe('rejected');
  expect(calls).toHaveLength(0);
  expect((await sendMail(payload,config,id,transport)).state).toBe('accepted');
  expect(calls[0]).toMatchObject({method:'POST',redirect:'error',headers:{Authorization:'Bearer '+config.key,'Idempotency-Key':'full-saas-auth-mail/'+id}});
  expect((await sendMail(payload,config,id,async()=>new Response('x'.repeat(9000),{status:200}))).state).toBe('retryable');
  expect((await sendMail(payload,config,id,async()=>new Response('',{status:400}))).state).toBe('rejected');
  expect((await sendMail(payload,config,id,async()=>new Response('',{status:429}))).state).toBe('retryable');
});
test('actual D1 outbox delivery claims, exact deterministic retry, immutable receipt, no external transport in preview',async()=>{
  const f=await fixture();
  try{
    const mail=await f.signup();
    const list=await listMail(f.query,config);expect(list).toHaveLength(1);expect(list[0]).not.toHaveProperty('url');
    expect(await inspectMail(f.query,config,mail.id)).toMatchObject({state:'ready',attempts:0});
    expect(await inspectMail(f.query,{...config,recipient:'other@example.invalid'},mail.id)).toEqual({state:'unavailable'});
    expect(await inspectMail(f.query,config,mail.id,mail.expires_at+1)).toEqual({state:'unavailable'});
    expect(mailPayload({...mail,url:'https://foreign.invalid/api/auth/verify-email?token=synthetic'},config)).toBeNull();
    expect((await f.db.prepare('SELECT count(*) AS n FROM app_email_delivery').first())?.n).toBe(0);
    let now=Date.now();
    const calls:{key:string;body:string}[]=[];
    const transport=async(_url:string,init:RequestInit)=>{
      const key=new Headers(init.headers).get('Idempotency-Key')??'',body=String(init.body);
      calls.push({key,body});
      if(calls.length===1)throw Error('Synthetic response lost');
      return new Response(JSON.stringify({id:'synthetic-receipt'}),{status:200});
    };
    const run=(overrides={})=>deliverMail({query:f.query,config,id:mail.id,transport,clock:()=>now,...overrides});
    expect(await run()).toEqual({state:'retryable',attempts:1});
    expect(await run()).toEqual({state:'not-claimed'});expect(calls).toHaveLength(1);
    now+=31_000;
    expect(await run({config:{...config,from:'changed@example.invalid'}})).toEqual({state:'not-claimed'});
    expect(await run()).toEqual({state:'accepted',attempts:2});
    expect(calls).toHaveLength(2);expect(calls[1]).toEqual(calls[0]);
    expect(JSON.parse(calls[0]!.body)).toMatchObject({from:config.from,to:[recipient]});
    expect(await run()).toEqual({state:'not-claimed'});expect(calls).toHaveLength(2);
    const receipt=await f.db.prepare('SELECT * FROM app_email_delivery').first();expect(receipt).toMatchObject({state:'accepted',attempts:2,provider_id:'synthetic-receipt'});
    expect(receipt).not.toHaveProperty('url');expect(JSON.stringify(receipt)).not.toContain(mail.url);
    await expect(f.db.prepare("UPDATE app_email_delivery SET state='retryable'").run()).rejects.toThrow();
    await expect(f.db.prepare('DELETE FROM app_email_delivery').run()).rejects.toThrow();
    await expect(f.db.prepare('UPDATE auth_local_mail SET url=?').bind('https://foreign.invalid').run()).rejects.toThrow();
  }finally{await f.mf.dispose()}
},30000);
test('current grant and account required, parallel delivery cannot duplicate, global quota enforced',async()=>{
  const f=await fixture();
  try{
    const verification=await f.signup();
    let sends=0,release:()=>void=()=>{},reached:()=>void=()=>{};
    const gate=new Promise<void>(resolve=>{release=resolve}),barrier=new Promise<void>(resolve=>{reached=resolve});
    const transport=async()=>{sends++;reached();await gate;return new Response(JSON.stringify({id:'synthetic-receipt'}),{status:200})};
    const run=(id:string,settings=config)=>deliverMail({query:f.query,config:settings,id,transport});
    const first=run(verification.id);
    try{await Promise.race([barrier,first.then(()=>{throw Error('No transport claim')})]);expect(await run(verification.id)).toEqual({state:'not-claimed'})}
    finally{release()}
    expect(await first).toEqual({state:'accepted',attempts:1});expect(sends).toBe(1);
    expect([200,303]).toContain((await f.app.request(verification.url,{},f.env)).status);
    expect(await inspectMail(f.query,config,verification.id)).toEqual({state:'unavailable'});
    expect(await readReceipt(f.query,config,verification.id)).toMatchObject({state:'accepted',attempts:1});
    expect(await readReceipt(f.query,{...config,recipient:'other@example.invalid'},verification.id)).toEqual({state:'unavailable'});
    expect((await f.post('request-password-reset',{email:recipient})).status).toBe(202);
    const reset=await f.db.prepare("SELECT id,url FROM auth_local_mail WHERE purpose='reset_password'").first<{id:string;url:string}>();
    if(!reset)throw Error('Missing synthetic recovery mail');
    expect(await run(reset.id)).toEqual({state:'accepted',attempts:1});
    const token=new URLSearchParams(new URL(reset.url).hash.slice(1)).get('reset');
    expect((await f.post('reset-password',{token,newPassword:'synthetic-new-delivery-password'})).status).toBe(200);
    expect(await inspectMail(f.query,config,reset.id)).toEqual({state:'unavailable'});
    const second=await f.signup('second@example.invalid'),third=await f.signup('third@example.invalid');
    expect(await run(second.id,{...config,recipient:second.recipient})).toEqual({state:'accepted',attempts:1});
    expect(await run(third.id,{...config,recipient:third.recipient})).toEqual({state:'not-claimed'});
    expect(sends).toBe(3);
  }finally{await f.mf.dispose()}
},30000);
