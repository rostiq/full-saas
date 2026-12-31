import { verifiedSessionPredicate,type VerifiedSession } from '../auth/authorization';
import { billingLimits,type BillingConfig } from './config';
import type { Checkout } from './provider';
import type { BillingEvent,KnownSubscription } from './event';

const args=(session:VerifiedSession)=>[session.sessionId,session.user.id,session.user.email] as const;
type StatusRow={subscription_state:'pending'|'active'|'inactive'|'conflict'|'canceled'|null;valid_until:number|null;subscription_price:string|null;open_expires:number|null;open_price:string|null;had_subscription:number;ledger_available:number;checkout_available:number};
export async function readBilling(db:D1Database,session:VerifiedSession,config:BillingConfig|null,now:number){
  const row=await db.prepare(`SELECT
      (SELECT state FROM app_billing_subscription b WHERE b.user_id=u.id AND b.state<>'canceled') AS subscription_state,
      (SELECT valid_until FROM app_billing_subscription b WHERE b.user_id=u.id AND b.state<>'canceled') AS valid_until,
      (SELECT c.price_id FROM app_billing_subscription b JOIN app_billing_checkout c ON c.operation_id=b.operation_id WHERE b.user_id=u.id AND b.state<>'canceled') AS subscription_price,
      (SELECT expires_at FROM app_billing_checkout c WHERE c.user_id=u.id AND c.state IN('reserved','created')) AS open_expires,
      (SELECT price_id FROM app_billing_checkout c WHERE c.user_id=u.id AND c.state IN('reserved','created')) AS open_price,
      EXISTS(SELECT 1 FROM app_billing_subscription b WHERE b.user_id=u.id) AS had_subscription,
      ((SELECT count(*) FROM app_billing_event)<?) AS ledger_available,
      ((SELECT count(*) FROM app_billing_checkout)<?) AS checkout_available
    FROM "user" u JOIN session s ON s.userId=u.id WHERE ${verifiedSessionPredicate}`).bind(billingLimits.events,billingLimits.checkouts,...args(session)).first<StatusRow>();
  return row?billingStatus(row,config,now):null;
}
function stateLabel(row:StatusRow,entitled:boolean){
  if(entitled)return 'active';
  if(row.subscription_state==='conflict')return 'conflict';
  if(row.subscription_state==='pending')return 'checkout_pending';
  if(row.subscription_state!==null)return 'inactive';
  if(row.open_expires!==null)return 'checkout_pending';
  return row.had_subscription?'canceled':'none';
}
function billingStatus(row:StatusRow,config:BillingConfig|null,now:number){
  if(!config)return {configured:false,testMode:true,state:'unavailable',entitled:false,canCheckout:false} as const;
  if(!row.ledger_available)return {configured:true,testMode:true,state:'conflict',entitled:false,canCheckout:false} as const;
  const entitled=row.subscription_state==='active'&&row.subscription_price===config.price&&(row.valid_until??0)>now;
  const canCheckout=row.subscription_state===null&&(row.open_expires===null?row.checkout_available===1:row.open_expires>now&&row.open_price===config.price);
  return {configured:true,testMode:true,state:stateLabel(row,entitled),entitled,canCheckout} as const;
}
async function openCheckout(db:D1Database,session:VerifiedSession){
  return db.prepare(`SELECT c.* FROM app_billing_checkout c JOIN "user" u ON u.id=c.user_id JOIN session s ON s.userId=u.id
    WHERE ${verifiedSessionPredicate} AND c.state IN('reserved','created')`).bind(...args(session)).first<Checkout>();
}
export async function reserveCheckout(db:D1Database,session:VerifiedSession,config:BillingConfig,now:number){
  const operation=crypto.randomUUID();
  await db.prepare(`INSERT INTO app_billing_checkout(operation_id,user_id,price_id,created_at,expires_at,state)
    SELECT ?,u.id,?,?,?,'reserved' FROM "user" u JOIN session s ON s.userId=u.id
    WHERE ${verifiedSessionPredicate}
      AND NOT EXISTS(SELECT 1 FROM app_billing_checkout WHERE user_id=u.id AND state IN('reserved','created'))
      AND NOT EXISTS(SELECT 1 FROM app_billing_subscription WHERE user_id=u.id AND state<>'canceled')
      AND (SELECT count(*) FROM app_billing_checkout)<?
      AND (SELECT count(*) FROM app_billing_event)<?
      AND (SELECT count(*) FROM app_billing_checkout WHERE user_id=u.id AND created_at>=?)<?
    ON CONFLICT DO NOTHING`).bind(operation,config.price,now,now+billingLimits.checkoutSeconds,...args(session),billingLimits.checkouts,billingLimits.events,
      now-billingLimits.daySeconds,billingLimits.perUserDaily).run();
  const row=await openCheckout(db,session);
  const ledger=await db.prepare('SELECT count(*) AS n FROM app_billing_event').first<{n:number}>();
  return row&&ledger&&ledger.n<billingLimits.events&&row.price_id===config.price&&row.expires_at>now?row:null;
}
export async function completeCheckout(db:D1Database,session:VerifiedSession,intent:Checkout,providerId:string,now:number){
  await db.prepare(`UPDATE app_billing_checkout SET provider_session_id=?,state='created'
    WHERE operation_id=? AND user_id=? AND price_id=? AND state='reserved' AND expires_at>?
      AND EXISTS(SELECT 1 FROM session s JOIN "user" u ON u.id=s.userId WHERE ${verifiedSessionPredicate})`)
    .bind(providerId,intent.operation_id,session.user.id,intent.price_id,now,...args(session)).run();
  const current=await openCheckout(db,session);
  const ledger=await db.prepare('SELECT count(*) AS n FROM app_billing_event').first<{n:number}>();
  return !!ledger&&ledger.n<billingLimits.events&&current?.operation_id===intent.operation_id&&current.state==='created'&&current.provider_session_id===providerId&&current.expires_at>now;
}
export async function recordEvent(db:D1Database,event:BillingEvent,digest:string,now:number){
  const prior=await db.prepare('SELECT digest FROM app_billing_event WHERE event_id=?').bind(event.event_id).first<{digest:string}>();
  if(prior)return prior.digest===digest?'accepted':'conflict';
  const inserted=await db.prepare(`INSERT INTO app_billing_event(event_id,digest,kind,operation_id,user_id,provider_session_id,subscription_id,customer_id,price_id,next_state,valid_until,event_at,received_at)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?
    WHERE (SELECT count(*) FROM app_billing_event)<? AND NOT EXISTS(SELECT 1 FROM app_billing_event WHERE event_id=?)
    RETURNING event_id`)
    .bind(event.event_id,digest,event.kind,event.operation_id,event.user_id,event.provider_session_id,event.subscription_id,event.customer_id,
      event.price_id,event.next_state,event.valid_until,event.event_at,now,billingLimits.events,event.event_id).first();
  if(inserted)return 'accepted';
  const after=await db.prepare('SELECT digest FROM app_billing_event WHERE event_id=?').bind(event.event_id).first<{digest:string}>();
  return after?after.digest===digest?'accepted':'conflict':'unavailable';
}

export const knownSubscription=(db:D1Database,id:string)=>db.prepare('SELECT subscription_id,operation_id,user_id,customer_id FROM app_billing_subscription WHERE subscription_id=?').bind(id).first<KnownSubscription>();
