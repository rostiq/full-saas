import { webhookMaxReceipts,webhookPageSize,webhookReceiptSchema,webhookReceiptPageSchema,type WebhookEvent } from '@full-saas/contracts';
import { actorQuery,actorArgs } from '../admin/store';
import type { VerifiedSession } from '../auth/authorization';
import { authReply } from '../auth/http';

const columns='event_id AS id,event_type AS type,status,received_at AS receivedAt';
type ReceiptRow={id:string;type:string;status:string;receivedAt:number;digest:string};
export function webhookFailure(status:number,code:string){
  return authReply(status,{error:{code,message:'Webhook request could not be completed'}});
}
/** Exactly one immutable, typed receipt is the entire initial business effect.
 * A retry is a receipt read, not another mutation. No external URL or side effect. */
export async function acceptEvent(db:D1Database,event:WebhookEvent,digest:string,now:number){
  await db.prepare(`INSERT INTO app_webhook_receipt(event_id,payload_digest,event_type,status,received_at)
    SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM app_webhook_receipt)<?
      AND NOT EXISTS(SELECT 1 FROM app_webhook_receipt WHERE event_id=?)
    ON CONFLICT(event_id) DO NOTHING`).bind(event.id,digest,event.type,event.status,now,webhookMaxReceipts,event.id).run();
  const row=await db.prepare(`SELECT ${columns},payload_digest AS digest FROM app_webhook_receipt WHERE event_id=?`).bind(event.id).first<ReceiptRow>();
  if(!row)return webhookFailure(503,'WEBHOOK_CAPACITY');
  if(row.digest!==digest)return webhookFailure(409,'WEBHOOK_EVENT_CONFLICT');
  return authReply(200,webhookReceiptSchema.parse({id:row.id,type:row.type,status:row.status,receivedAt:row.receivedAt}));
}
export async function listReceipts(db:D1Database,actor:VerifiedSession){
  const {results}=await db.prepare(`WITH authorized AS (${actorQuery}) SELECT ${columns}
    FROM authorized LEFT JOIN app_webhook_receipt ON 1=1 ORDER BY received_at DESC,event_id LIMIT ?`)
    .bind(...actorArgs(actor),webhookPageSize).all<ReceiptRow>();
  return results.length?authReply(200,webhookReceiptPageSchema.parse({receipts:results.filter(row=>row.id!==null)})):webhookFailure(403,'FORBIDDEN');
}
