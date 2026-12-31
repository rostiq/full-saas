import { createHmac,createHash,randomUUID,randomBytes } from 'node:crypto';
import { expect } from 'vitest';
import { webhookReceiptSchema,webhookReceiptPageSchema,webhookMaxReceipts } from '@full-saas/contracts';
import { acceptEvent } from '../apps/api/src/features/webhooks/store';
import type { createApp } from '../apps/api/src/app';
import type { WebhookBindings } from '../apps/api/src/features/webhooks/routes';

const syntheticSecret=randomBytes(32).toString('base64url');
export async function proveWebhookDelivery(app:ReturnType<typeof createApp>,env:()=>WebhookBindings,origin:string){
  const id=randomUUID(),body=JSON.stringify({id,type:'integration.status',status:'healthy'});
  function deliver(payload=body,{timestamp=Date.now(),secret=syntheticSecret,headers={},bindings={...env(),FULL_SAAS_WEBHOOK_SECRET:syntheticSecret}}:{timestamp?:number;secret?:string;headers?:Record<string,string>;bindings?:WebhookBindings}={}){
    const signature='v1='+createHmac('sha256',secret).update(timestamp+'.'+payload).digest('hex');
    return app.request(origin+'/api/webhooks/receive',{method:'POST',headers:{'Content-Type':'application/json','X-FullSaaS-Timestamp':String(timestamp),'X-FullSaaS-Signature':signature,...headers},body:payload},bindings);
  }
  expect((await deliver(body,{bindings:env()})).status).toBe(404);
  expect((await deliver(body,{bindings:{...env(),FULL_SAAS_WEBHOOK_SECRET:env().BETTER_AUTH_SECRET}})).status).toBe(404);
  expect((await deliver(body,{secret:randomBytes(32).toString('base64url')})).status).toBe(401);
  const fixed=Date.now(),signature='v1='+createHmac('sha256',syntheticSecret).update(fixed+'.'+body).digest('hex');
  expect((await deliver(body+' ',{timestamp:fixed,headers:{'X-FullSaaS-Signature':signature}})).status).toBe(401);
  expect((await deliver(body,{timestamp:Date.now()-301_000})).status).toBe(401);
  expect((await deliver(body,{timestamp:Date.now()+301_000})).status).toBe(401);
  expect((await deliver(body,{headers:{Cookie:'synthetic-test'}})).status).toBe(400);
  expect((await deliver(body,{headers:{Origin:origin}})).status).toBe(400);
  expect((await deliver(body,{headers:{'X-FullSaaS-Signature':'v1='+'0'.repeat(64)+',v1='+'0'.repeat(64)}})).status).toBe(401);
  expect((await deliver(body,{headers:{'Content-Encoding':'gzip'}})).status).toBe(400);
  expect((await deliver(' '.repeat(4097))).status).toBe(413);
  expect((await deliver(JSON.stringify({id,type:'integration.status',status:'healthy',role:'admin'}))).status).toBe(400);
  const replies=await Promise.all([deliver(),deliver(),deliver()]);
  expect(replies.map(r=>r.status)).toEqual([200,200,200]);
  const receipts=await Promise.all(replies.map(async response=>{
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    return webhookReceiptSchema.parse(await response.json());
  }));
  expect(receipts[1]).toEqual(receipts[0]);expect(receipts[2]).toEqual(receipts[0]);
  expect(receipts[0]).toMatchObject({id,type:'integration.status',status:'healthy'});
  expect(webhookReceiptSchema.parse(await (await deliver()).json())).toEqual(receipts[0]);
  expect((await deliver(body.replace('healthy','down'))).status).toBe(409);
  expect((await deliver(body+' ')).status).toBe(409);
  const db=env().DB!;
  expect((await db.prepare('SELECT count(*) AS n FROM app_webhook_receipt').first())?.n).toBe(1);
  const stored=await db.prepare('SELECT payload_digest AS digest,status FROM app_webhook_receipt WHERE event_id=?').bind(id).first();
  expect(stored).toEqual({digest:createHash('sha256').update(body).digest('hex'),status:'healthy'});
  await expect(db.prepare("UPDATE app_webhook_receipt SET status='down' WHERE event_id=?").bind(id).run()).rejects.toThrow();
  await expect(db.prepare('DELETE FROM app_webhook_receipt WHERE event_id=?').bind(id).run()).rejects.toThrow();
}
export async function proveWebhookAdmin(app:ReturnType<typeof createApp>,env:()=>WebhookBindings,origin:string,admin:string,member:string){
  const route=origin+'/api/app/admin/webhooks';
  const read=(cookie:string)=>app.request(route,{headers:{Cookie:cookie}},env());
  expect((await read('')).status).toBe(401);expect((await read(member)).status).toBe(403);
  const response=await read(admin);expect(response.status).toBe(200);expect(response.headers.get('Cache-Control')).toBe('no-store');
  const data=webhookReceiptPageSchema.parse(await response.json());
  expect(data.receipts).toHaveLength(1);expect(data.receipts[0]?.status).toBe('healthy');
}
export async function proveWebhookCapacity(db:D1Database){
  const now=Date.now(),id=randomUUID(),digest='1'.repeat(64),event={id,type:'integration.status' as const,status:'degraded' as const};
  const first=await acceptEvent(db,event,digest,now);expect(first.status).toBe(200);
  await db.prepare(`WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<?)
    INSERT INTO app_webhook_receipt(event_id,payload_digest,event_type,status,received_at)
    SELECT printf('00000000-0000-4000-8000-%012x',x),?,'integration.status','healthy',? FROM n`).bind(webhookMaxReceipts-1,digest,now).run();
  expect((await db.prepare('SELECT count(*) AS n FROM app_webhook_receipt').first())?.n).toBe(webhookMaxReceipts);
  expect((await acceptEvent(db,{...event,id:randomUUID()},digest,now)).status).toBe(503);
  expect((await acceptEvent(db,event,digest,now+100)).status).toBe(200);
  expect((await acceptEvent(db,event,'2'.repeat(64),now+100)).status).toBe(409);
}
