import { test,expect } from 'vitest';
import { Miniflare } from 'miniflare';
import { randomBytes,randomUUID } from 'node:crypto';
import { readFileSync,readdirSync } from 'node:fs';
import { createApp } from '../apps/api/src/app';
import { bootstrapQuery } from '../scripts/local-admin-bootstrap-query.mjs';
import { aiLimits } from '@full-saas/contracts';
import { generateLocalAnswer } from '../apps/api/src/features/ai/provider';

const origin='http://127.0.0.1:5173',email='ai@example.invalid',otherEmail='ai-other@example.invalid',password='synthetic-ai-password';
const model='synthetic-local:1b',digest='a'.repeat(64),prompt='Only this synthetic prompt.';
const config={model,digest};
const aiEnv={FULL_SAAS_AI_MODE:'ollama-local',FULL_SAAS_AI_LOCAL_ONLY_CONFIRMED:'1',FULL_SAAS_AI_MODEL:model,FULL_SAAS_AI_MODEL_DIGEST:digest};
type Variant='normal'|'remote'|'wrongDigest'|'tooManyTokens'|'tools'|'wrongModel'|'zeroTokens';
function tags(variant:Variant){
  return Response.json({models:[{name:model,model,digest:variant==='wrongDigest'?'b'.repeat(64):digest,size:123456,details:{format:'gguf'},...(variant==='remote'?{remote_host:'https://external.invalid'}:{})}]});
}
function modelAnswer(variant:Variant){
  const evalCount=variant==='tooManyTokens'?aiLimits.outputTokens+1:variant==='zeroTokens'?0:8;
  return Response.json({model:variant==='wrongModel'?'other-local':model,done:true,message:{role:'assistant',content:'Synthetic answer.',thinking:'Synthetic private reasoning, not returned',...(variant==='tools'?{tool_calls:[{function:{name:'synthetic'}}]}:{})},prompt_eval_count:12,eval_count:evalCount});
}
function fakeModel(){
  const calls:string[]=[],inputs:unknown[]=[];
  let variant:Variant='normal',pause:Promise<void>|null=null,signal:()=>void=()=>{};
  const transport=async(input:RequestInfo|URL,init?:RequestInit)=>{
    const url=String(input);calls.push(url);
    expect(init?.redirect).toBe('error');expect(init?.signal).toBeDefined();
    if(url==='http://127.0.0.1:11434/api/tags'){
      expect(init?.method).toBe('GET');
      return tags(variant);
    }
    expect(url).toBe('http://127.0.0.1:11434/api/chat');expect(init?.method).toBe('POST');
    const body=JSON.parse(String(init?.body));inputs.push(body);
    expect(body).toEqual({model,messages:[{role:'user',content:prompt}],stream:false,think:false,keep_alive:0,options:{num_ctx:aiLimits.contextTokens,num_predict:aiLimits.outputTokens}});
    signal();if(pause)await pause;
    return modelAnswer(variant);
  };
  return {calls,inputs,transport:transport as typeof fetch,variant:(value:Variant)=>{variant=value},pauseChat(){
    let release:()=>void=()=>{};pause=new Promise<void>(resolve=>{release=resolve});
    const reached=new Promise<void>(resolve=>{signal=resolve});
    return {reached,release};
  }};
}
async function fixture(){
  const mf=new Miniflare({host:'127.0.0.1',port:0,cf:false,telemetry:{enabled:false},workers:[{config:{name:'ai-proof',compatibilityDate:'2026-12-29',manifest:{mainModule:'index.js',modulesRoot:process.cwd(),modules:{'index.js':{type:'esm',contents:'export default {fetch(){return new Response("fixture")}}'}}},env:{DB:{type:'d1',id:randomUUID()}}}}]});
  const db=await mf.getD1Database('DB','ai-proof') as unknown as D1Database;
  for(const file of readdirSync('apps/api/migrations').filter(f=>f.endsWith('.sql')).sort()){
    const source=readFileSync('apps/api/migrations/'+file,'utf8');
    for(const sql of source.split(source.includes('-- statement-breakpoint')?'-- statement-breakpoint':';').map(x=>x.trim()).filter(Boolean))await db.prepare(sql).run();
  }
  const provider=fakeModel(),app=createApp(async()=>true,()=>{},provider.transport);
  const env={DB:db,FULL_SAAS_AUTH_MODE:'local',BETTER_AUTH_SECRET:randomBytes(32).toString('base64url'),...aiEnv};
  const post=(path:string,body:unknown,cookie='',overrides:Record<string,string>={})=>app.request(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(body)},{...env,...overrides});
  const get=(path:string,cookie='',overrides:Record<string,string>={})=>app.request(origin+path,{headers:{Cookie:cookie}},{...env,...overrides});
  async function register(address:string){
    expect((await post('/api/auth/sign-up/email',{name:'Synthetic AI',email:address,password})).status).toBe(202);
    const mail=await db.prepare("SELECT url FROM auth_local_mail WHERE recipient=? AND purpose='verify_email'").bind(address).first<{url:string}>();if(!mail)throw Error('Missing synthetic mail');
    expect([200,303]).toContain((await app.request(mail.url,{},env)).status);
    return db.prepare('SELECT u.id,a.state,a.revision FROM "user" u JOIN app_account_access a ON a.user_id=u.id WHERE u.email=?').bind(address).first<{id:string;state:string;revision:number}>();
  }
  async function login(address:string){
    const result=await post('/api/auth/sign-in/email',{email:address,password});expect(result.status).toBe(200);
    const cookie=result.headers.getSetCookie().find(value=>value.includes('session_token='))?.split(';')[0];if(!cookie)throw Error('Missing synthetic session');
    return cookie;
  }
  return {mf,db,app,env,provider,post,get,register,login};
}
type Fixture=Awaited<ReturnType<typeof fixture>>;
async function identities(f:Fixture){
  const a=await f.register(email);if(!a)throw Error('Missing first local account');
  expect((await f.db.prepare(bootstrapQuery(email)).all()).results).toHaveLength(1);
  const owner=await f.login(email);
  const b=await f.register(otherEmail);if(!b)throw Error('Missing second local account');
  if(b.state==='suspended')expect((await f.post('/api/app/admin/access',{userId:b.id,role:'member',state:'active',expectedRevision:b.revision,operationId:randomUUID()},owner)).status).toBe(200);
  return {owner,other:await f.login(otherEmail),userId:a.id};
}
test('provider only contacts fixed local installed pinned model and fails closed for remote or invalid output',async()=>{
  const f=fakeModel();
  const expected={text:'Synthetic answer.',promptTokens:12,outputTokens:8};
  expect(await generateLocalAnswer(config,prompt,f.transport)).toEqual(expected);
  expect(f.calls).toEqual(['http://127.0.0.1:11434/api/tags','http://127.0.0.1:11434/api/chat']);
  for(const variant of ['remote','wrongDigest'] as const){
    f.variant(variant);const before=f.calls.length;
    expect(await generateLocalAnswer(config,prompt,f.transport)).toBeNull();expect(f.calls.length-before).toBe(1);
  }
  for(const variant of ['tooManyTokens','wrongModel','tools','zeroTokens'] as const){
    f.variant(variant);expect(await generateLocalAnswer(config,prompt,f.transport)).toBeNull();
  }
});
test('actual scoped local inference, configuration, quotas and concurrent reservation with no retained text',async()=>{
  const f=await fixture();
  try{
    const {owner,other}=await identities(f);
    expect((await f.get('/api/app/ai')).status).toBe(401);
    expect(await (await f.get('/api/app/ai',owner,{FULL_SAAS_AI_LOCAL_ONLY_CONFIRMED:'0'})).json()).toMatchObject({configured:false,remaining:0});
    expect((await f.post('/api/app/ai',{prompt},owner,{FULL_SAAS_AI_MODEL:'synthetic:cloud'})).status).toBe(404);
    expect((await f.post('/api/app/ai',{prompt,model:'other'},owner)).status).toBe(400);
    expect((await f.post('/api/app/ai',{prompt:'x'.repeat(aiLimits.promptChars+1)},owner)).status).toBe(400);
    expect((await f.app.request(origin+'/api/app/ai',{method:'POST',headers:{Origin:'https://foreign.invalid','Content-Type':'application/json',Cookie:owner},body:JSON.stringify({prompt})},f.env)).status).toBe(403);
    expect(f.provider.calls).toHaveLength(0);
    const barrier=f.provider.pauseChat(),first=f.post('/api/app/ai',{prompt},owner);
    try{
      await Promise.race([barrier.reached,first.then(()=>{throw Error('No actual inference claim')})]);
      expect((await f.post('/api/app/ai',{prompt},other)).status).toBe(429);
      expect(f.provider.inputs).toHaveLength(1);
    }finally{barrier.release()}
    const reply=await first;expect(reply.status).toBe(200);
    expect(await reply.json()).toEqual({text:'Synthetic answer.',promptTokens:12,outputTokens:8});
    expect((await f.post('/api/app/ai',{prompt},owner)).status).toBe(429);
    expect(await (await f.get('/api/app/ai',owner)).json()).toMatchObject({remaining:4,busy:true});
    expect(await (await f.get('/api/app/ai',other)).json()).toMatchObject({remaining:5,busy:false});
    const receipt=await f.db.prepare('SELECT * FROM app_ai_run').first();
    expect(receipt).toMatchObject({state:'succeeded',prompt_tokens:12,output_tokens:8});
    expect(JSON.stringify(receipt)).not.toContain(prompt);expect(JSON.stringify(receipt)).not.toContain('Synthetic answer');
    await expect(f.db.prepare('UPDATE app_ai_run SET output_tokens=10').run()).rejects.toThrow();
    await expect(f.db.prepare('DELETE FROM app_ai_run').run()).rejects.toThrow();
    f.provider.variant('wrongDigest');
    expect((await f.post('/api/app/ai',{prompt},other)).status).toBe(503);
    expect((await f.db.prepare("SELECT count(*) AS n FROM app_ai_run WHERE state='failed'").first())?.n).toBe(1);
  }finally{await f.mf.dispose()}
},30000);
test('revoked session cannot receive a late answer; failed attempt consumes quota and cools down',async()=>{
  const f=await fixture();
  try{
    const {owner,other}=await identities(f);
    const barrier=f.provider.pauseChat(),pending=f.post('/api/app/ai',{prompt},owner);
    try{
      await Promise.race([barrier.reached,pending.then(()=>{throw Error('No actual inference claim')})]);
      expect((await f.post('/api/auth/sign-out',{},owner)).status).toBe(200);
    }finally{barrier.release()}
    expect((await pending).status).toBe(401);
    const receipt=await f.db.prepare('SELECT state,prompt_tokens,output_tokens FROM app_ai_run').first();
    expect(receipt).toEqual({state:'failed',prompt_tokens:null,output_tokens:null});
    expect((await f.post('/api/app/ai',{prompt},other)).status).toBe(429);
    expect(f.provider.inputs).toHaveLength(1);
  }finally{await f.mf.dispose()}
},30000);
test('durable per-user and global daily attempt caps prevent provider calls',async()=>{
  const f=await fixture();
  try{
    const {owner,other,userId}=await identities(f);
    const created=Date.now()-aiLimits.leaseMs-1000;
    // Disposable historical receipt fixture; no real model calls or user text.
    for(let index=0;index<aiLimits.globalDaily;index++){
      const id=randomUUID();
      await f.db.prepare("INSERT INTO app_ai_run(run_id,user_id,created_at,lease_until,state) VALUES(?,?,?,?,'reserved')").bind(id,userId,created,created+aiLimits.leaseMs).run();
      await f.db.prepare("UPDATE app_ai_run SET state='failed',finished_at=? WHERE run_id=?").bind(created+1,id).run();
    }
    expect(await (await f.get('/api/app/ai',owner)).json()).toMatchObject({remaining:0});
    expect(await (await f.get('/api/app/ai',other)).json()).toMatchObject({remaining:0});
    expect((await f.post('/api/app/ai',{prompt},other)).status).toBe(429);
    expect(f.provider.calls).toHaveLength(0);
  }finally{await f.mf.dispose()}
},30000);
