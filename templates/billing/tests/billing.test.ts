import { test,expect } from 'vitest';
import { Miniflare } from 'miniflare';
import { createHmac,randomBytes,randomUUID } from 'node:crypto';
import { readFileSync,readdirSync } from 'node:fs';
import { createApp } from '../apps/api/src/app';
import { bootstrapQuery } from '../scripts/local-admin-bootstrap-query.mjs';
import { billingCheckoutUrlSchema } from '@full-saas/contracts';
import { stripeVersion,billingLimits } from '../apps/api/src/features/billing/config';

const origin='http://127.0.0.1:5173',email='billing@example.invalid',otherEmail='billing-other@example.invalid',password='synthetic-billing-password';
const price='price_synthetic',webhookSecret='whsec_'+'synthetic-fixture';
const billingEnv={FULL_SAAS_BILLING_MODE:'stripe-test-local',STRIPE_TEST_SECRET_KEY:'sk_'+'test_'+'syntheticFixture',STRIPE_TEST_PRICE_ID:price,STRIPE_TEST_WEBHOOK_SECRET:webhookSecret};
type ProviderCall={body:URLSearchParams;key:string;sessionId:string};
function fakeCheckout(){
  const calls:ProviderCall[]=[];
  let invalid=false;
  const transport=async(input:RequestInfo|URL,init?:RequestInit)=>{
    expect(String(input)).toBe('https://api.stripe.com/v1/checkout/sessions');
    expect(init?.method).toBe('POST');expect(init?.redirect).toBe('error');
    const headers=new Headers(init?.headers),body=new URLSearchParams(String(init?.body));
    expect(headers.get('Authorization')).toBe('Bearer '+billingEnv.STRIPE_TEST_SECRET_KEY);
    expect(headers.get('Stripe-Version')).toBe(stripeVersion);
    expect(body.get('line_items[0][price]')).toBe(price);expect(body.get('line_items[0][quantity]')).toBe('1');
    expect(body.get('mode')).toBe('subscription');expect(body.has('customer_email')).toBe(false);
    const operation=body.get('client_reference_id')??'',userId=body.get('metadata[full_saas_user]')??'';
    expect(body.get('metadata[full_saas_operation]')).toBe(operation);
    expect(body.get('subscription_data[metadata][full_saas_operation]')).toBe(operation);
    const key=headers.get('Idempotency-Key')??'',sessionId='cs_test_'+operation.replaceAll('-','');
    expect(key).toBe('full-saas-test-checkout/'+operation);calls.push({body,key,sessionId});
    return Response.json({id:sessionId,object:'checkout.session',livemode:invalid,mode:'subscription',status:'open',client_reference_id:operation,
      expires_at:Number(body.get('expires_at')),url:'https://checkout.stripe.com/c/pay/'+sessionId,metadata:{full_saas_user:userId,full_saas_operation:operation}});
  };
  return {calls,transport:transport as typeof fetch,invalidResponse:(value:boolean)=>{invalid=value}};
}
async function fixture(){
  const mf=new Miniflare({host:'127.0.0.1',port:0,cf:false,telemetry:{enabled:false},workers:[{config:{name:'billing-proof',compatibilityDate:'2026-12-29',manifest:{mainModule:'index.js',modulesRoot:process.cwd(),modules:{'index.js':{type:'esm',contents:'export default {fetch(){return new Response("fixture")}}'}}},env:{DB:{type:'d1',id:randomUUID()}}}}]});
  const db=await mf.getD1Database('DB','billing-proof') as unknown as D1Database;
  for(const file of readdirSync('apps/api/migrations').filter(f=>f.endsWith('.sql')).sort()){
    const source=readFileSync('apps/api/migrations/'+file,'utf8');
    for(const sql of source.split(source.includes('-- statement-breakpoint')?'-- statement-breakpoint':';').map(x=>x.trim()).filter(Boolean))await db.prepare(sql).run();
  }
  const provider=fakeCheckout(),app=createApp(async()=>true,()=>{},provider.transport);
  const env={DB:db,FULL_SAAS_AUTH_MODE:'local',BETTER_AUTH_SECRET:randomBytes(32).toString('base64url'),...billingEnv};
  const post=(path:string,body:unknown,cookie='',overrides:Record<string,string>={})=>app.request(origin+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(body)},{...env,...overrides});
  const get=(path:string,cookie='',overrides:Record<string,string>={})=>app.request(origin+path,{headers:{Cookie:cookie}}, {...env,...overrides});
  async function register(address:string){
    expect((await post('/api/auth/sign-up/email',{name:'Synthetic Billing',email:address,password})).status).toBe(202);
    const mail=await db.prepare("SELECT url FROM auth_local_mail WHERE recipient=? AND purpose='verify_email'").bind(address).first<{url:string}>();if(!mail)throw Error('Missing synthetic mail');
    expect([200,303]).toContain((await app.request(mail.url,{},env)).status);
    return db.prepare('SELECT u.id,a.state,a.revision FROM "user" u JOIN app_account_access a ON a.user_id=u.id WHERE u.email=?').bind(address).first<{id:string;state:string;revision:number}>();
  }
  async function login(address:string){
    const result=await post('/api/auth/sign-in/email',{email:address,password});expect(result.status).toBe(200);
    const cookie=result.headers.getSetCookie().find(value=>value.includes('session_token='))?.split(';')[0];if(!cookie)throw Error('Missing local session');
    return cookie;
  }
  async function hook(body:unknown,signatureValid=true,stamp=Math.floor(Date.now()/1000)){
    const raw=JSON.stringify(body),mac=createHmac('sha256',webhookSecret).update(stamp+'.').update(raw).digest('hex');
    return app.request(origin+'/api/billing/webhook',{method:'POST',headers:{'Content-Type':'application/json','Stripe-Signature':'t='+stamp+',v1='+(signatureValid?mac:'0'.repeat(64))},body:raw},env);
  }
  return {mf,db,app,env,provider,post,get,register,login,hook};
}
type Fixture=Awaited<ReturnType<typeof fixture>>;
async function identities(f:Fixture){
  const a=await f.register(email);if(!a)throw Error('Missing first user');
  expect((await f.db.prepare(bootstrapQuery(email)).all()).results).toHaveLength(1);
  const owner=await f.login(email);
  const b=await f.register(otherEmail);if(!b)throw Error('Missing second user');
  if(b.state==='suspended')expect((await f.post('/api/app/admin/access',{userId:b.id,role:'member',state:'active',expectedRevision:b.revision,operationId:randomUUID()},owner)).status).toBe(200);
  const other=await f.login(otherEmail);
  return {owner,other,userId:a.id};
}
type CheckoutFixture={operation:string;session:string;userId:string;sub:string;customer:string};
const timestamp=()=>Math.floor(Date.now()/1000);
function envelope(type:string,object:unknown,created=timestamp(),id='evt_'+randomUUID().replaceAll('-','')){
  return {id,object:'event',livemode:false,api_version:stripeVersion,created,type,data:{object}};
}
function metadata(c:CheckoutFixture){return {full_saas_user:c.userId,full_saas_operation:c.operation}}
function checkoutEvent(c:CheckoutFixture,expired=false){
  return envelope(expired?'checkout.session.expired':'checkout.session.completed',{id:c.session,object:'checkout.session',livemode:false,mode:'subscription',status:expired?'expired':'complete',
    client_reference_id:c.operation,metadata:metadata(c),customer:expired?null:c.customer,subscription:expired?null:c.sub});
}
function subscriptionEvent(c:CheckoutFixture,status:string,created:number,selectedPrice=price,type='customer.subscription.updated',periodEnd=created+3600){
  return envelope(type,{id:c.sub,object:'subscription',livemode:false,customer:c.customer,metadata:metadata(c),status,collection_method:'charge_automatically',pause_collection:null,
    items:{has_more:false,data:[{price:{id:selectedPrice,livemode:false,type:'recurring'},quantity:1,current_period_end:periodEnd}]}},created);
}
async function state(f:Fixture,cookie:string,expected:string,entitled:boolean){
  const response=await f.get('/api/app/billing?checkout=return',cookie);
  expect(response.status).toBe(200);expect(await response.json()).toMatchObject({state:expected,entitled,testMode:true});
}
async function makeCheckout(f:Fixture,cookie:string,userId:string){
  const result=await f.post('/api/app/billing',{},cookie);expect(result.status).toBe(200);
  const call=f.provider.calls.at(-1);if(!call)throw Error('Missing synthetic checkout call');
  const operation=call.body.get('client_reference_id')??'';
  const data=await result.json();expect(data).toEqual({url:'https://checkout.stripe.com/c/pay/'+call.sessionId});
  return {operation,session:call.sessionId,userId,sub:'sub_'+operation.replaceAll('-',''),customer:'cus_'+operation.replaceAll('-','')};
}
test('test billing checkout is scoped, disabled by default, idempotent and never grants on redirect',async()=>{
  const f=await fixture();
  try{
    const {owner,other,userId}=await identities(f);
    expect((await f.get('/api/app/billing')).status).toBe(401);
    expect(await (await f.get('/api/app/billing',owner,{FULL_SAAS_BILLING_MODE:'off'})).json()).toMatchObject({configured:false,entitled:false});
    expect((await f.post('/api/app/billing',{},owner,{STRIPE_TEST_SECRET_KEY:'sk_'+'live_'+'syntheticFixture'})).status).toBe(404);
    expect((await f.post('/api/app/billing',{priceId:'price_wrong'},owner)).status).toBe(400);
    expect((await f.app.request(origin+'/api/app/billing',{method:'POST',headers:{Origin:'https://foreign.invalid','Content-Type':'application/json',Cookie:owner},body:'{}'},f.env)).status).toBe(403);
    expect(f.provider.calls).toHaveLength(0);
    expect(billingCheckoutUrlSchema.safeParse('https://checkout.stripe.com/c/pay/cs_live_synthetic').success).toBe(false);
    expect(billingCheckoutUrlSchema.safeParse('https://other.invalid/c/pay/cs_test_synthetic').success).toBe(false);
    f.provider.invalidResponse(true);
    expect((await f.post('/api/app/billing',{},owner)).status).toBe(503);
    f.provider.invalidResponse(false);
    const [a,b]=await Promise.all([makeCheckout(f,owner,userId),makeCheckout(f,owner,userId)]);
    expect(a.operation).toBe(b.operation);expect(a.session).toBe(b.session);
    expect(new Set(f.provider.calls.map(c=>c.key)).size).toBe(1);
    expect((await f.db.prepare('SELECT count(*) AS n FROM app_billing_checkout').first())?.n).toBe(1);
    await state(f,owner,'checkout_pending',false);await state(f,other,'none',false);
  }finally{await f.mf.dispose()}
},30000);
test('only exact signed subscription events grant entitlement; stale, replay, tie and cross-account cases fail closed',async()=>{
  const f=await fixture();
  try{
    const {owner,other,userId}=await identities(f),c=await makeCheckout(f,owner,userId),now=timestamp();
    expect((await f.hook(subscriptionEvent(c,'active',now))).status).toBe(503);
    expect((await f.hook(checkoutEvent(c),false)).status).toBe(401);
    expect((await f.hook(checkoutEvent(c),true,now-1000)).status).toBe(401);
    expect((await f.hook({...checkoutEvent(c),livemode:true})).status).toBe(400);
    expect((await f.hook(checkoutEvent({...c,session:'cs_test_wrongSession'}))).status).toBe(503);
    expect((await f.hook(checkoutEvent(c))).status).toBe(200);
    await state(f,owner,'checkout_pending',false);
    const active=subscriptionEvent(c,'active',now+1);
    expect((await f.hook(active)).status).toBe(200);await state(f,owner,'active',true);await state(f,other,'none',false);
    expect((await f.hook(active)).status).toBe(200);
    expect((await f.hook({...subscriptionEvent(c,'past_due',now+1),id:active.id})).status).toBe(409);
    expect((await f.hook(subscriptionEvent(c,'past_due',now))).status).toBe(200);await state(f,owner,'active',true);
    expect((await f.hook(subscriptionEvent(c,'past_due',now+1))).status).toBe(200);await state(f,owner,'conflict',false);
    expect((await f.hook(subscriptionEvent(c,'active',now+2))).status).toBe(200);await state(f,owner,'active',true);
    expect((await f.hook(subscriptionEvent(c,'active',now+3,'price_wrong'))).status).toBe(200);await state(f,owner,'inactive',false);
    expect((await f.hook(subscriptionEvent(c,'active',now+4))).status).toBe(200);await state(f,owner,'active',true);
    const missingMetadata=subscriptionEvent(c,'active',now+5);
    const missingObject={...(missingMetadata.data.object as Record<string,unknown>),metadata:{}};
    expect((await f.hook({...missingMetadata,data:{object:missingObject}})).status).toBe(200);
    await state(f,owner,'inactive',false);
    expect((await f.hook(subscriptionEvent(c,'active',now+6))).status).toBe(200);await state(f,owner,'active',true);
    const paused=subscriptionEvent(c,'active',now+7);
    expect((await f.hook({...paused,data:{object:{...(paused.data.object as Record<string,unknown>),pause_collection:{behavior:'void'}}}})).status).toBe(200);
    await state(f,owner,'inactive',false);
    expect((await f.hook(subscriptionEvent(c,'active',now+8,price,'customer.subscription.updated',now-1))).status).toBe(200);
    await state(f,owner,'inactive',false);
    expect((await f.hook(subscriptionEvent(c,'active',now+9))).status).toBe(200);await state(f,owner,'active',true);
    const end=subscriptionEvent(c,'canceled',now+10,price,'customer.subscription.deleted');
    expect((await f.hook(end)).status).toBe(200);await state(f,owner,'canceled',false);
    expect((await f.hook(subscriptionEvent(c,'active',now+11))).status).toBe(200);await state(f,owner,'canceled',false);
    await expect(f.db.prepare("UPDATE app_billing_subscription SET state='active',valid_until=9999999999").run()).rejects.toThrow();
    await expect(f.db.prepare('DELETE FROM app_billing_event').run()).rejects.toThrow();
    const next=await makeCheckout(f,owner,userId);expect(next.operation).not.toBe(c.operation);
    const impossible=checkoutEvent(next,true);
    expect((await f.hook({...impossible,data:{object:{...(impossible.data.object as Record<string,unknown>),subscription:next.sub}}})).status).toBe(400);
    expect((await f.hook(checkoutEvent(next,true))).status).toBe(200);
    const fresh=await makeCheckout(f,owner,userId);expect(fresh.operation).not.toBe(next.operation);
  }finally{await f.mf.dispose()}
},30000);

test('full billing receipt ledger withholds previously active entitlement instead of missing a revocation',async()=>{
  const f=await fixture();
  try{
    const {owner,userId}=await identities(f),c=await makeCheckout(f,owner,userId),now=timestamp();
    expect((await f.hook(checkoutEvent(c))).status).toBe(200);
    expect((await f.hook(subscriptionEvent(c,'active',now))).status).toBe(200);
    await state(f,owner,'active',true);
    // Synthetic load fixture only. No real provider event is fabricated.
    const remaining=billingLimits.events-2;
    for(let start=0;start<remaining;start+=500){
      const length=Math.min(500,remaining-start);
      await f.db.prepare(`WITH RECURSIVE load(n) AS (SELECT 0 UNION ALL SELECT n+1 FROM load WHERE n+1<?)
        INSERT INTO app_billing_event(event_id,digest,kind,operation_id,user_id,subscription_id,customer_id,price_id,next_state,valid_until,event_at,received_at)
        SELECT 'evt_synthetic_load_'||(n+?),lower(hex(randomblob(32))),'subscription',?,?,?,?,?, 'active',?,?,? FROM load`)
        .bind(length,start,c.operation,c.userId,c.sub,c.customer,price,now+3600,now,now).run();
    }
    expect((await f.db.prepare('SELECT count(*) AS n FROM app_billing_event').first())?.n).toBe(billingLimits.events);
    await state(f,owner,'conflict',false);
    expect((await f.hook(subscriptionEvent(c,'canceled',now+1,price,'customer.subscription.deleted'))).status).toBe(503);
  }finally{await f.mf.dispose()}
},30000);
