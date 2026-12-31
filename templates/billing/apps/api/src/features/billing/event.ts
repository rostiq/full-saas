import { z } from 'zod';
import { stripeVersion,billingLimits,type BillingConfig } from './config';

const stripeId=(prefix:string)=>z.string().regex(new RegExp('^'+prefix+'[A-Za-z0-9_]{4,256}$','u'));
const metadata=z.object({full_saas_user:z.string().min(1).max(128),full_saas_operation:z.uuid()});
const envelope=z.object({id:stripeId('evt_'),object:z.literal('event'),livemode:z.literal(false),api_version:z.literal(stripeVersion),
  created:z.number().int().positive(),type:z.string().max(128),data:z.object({object:z.unknown()})});
const checkout=z.object({id:stripeId('cs_test_'),object:z.literal('checkout.session'),livemode:z.literal(false),mode:z.literal('subscription'),
  status:z.enum(['complete','expired']),client_reference_id:z.string(),metadata,customer:stripeId('cus_').nullable().optional(),subscription:stripeId('sub_').nullable().optional()});
const item=z.object({price:z.object({id:stripeId('price_'),livemode:z.literal(false),type:z.literal('recurring')}),quantity:z.number().int(),current_period_end:z.number().int().positive()});
const subscription=z.object({id:stripeId('sub_'),object:z.literal('subscription'),livemode:z.literal(false),customer:stripeId('cus_'),metadata:z.unknown().optional(),pause_collection:z.unknown().optional(),
  status:z.enum(['incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused']),collection_method:z.string(),
  items:z.object({has_more:z.boolean(),data:z.array(z.unknown()).max(50)})});
export type BillingEvent={event_id:string;event_at:number;kind:'bind'|'expire'|'subscription';operation_id:string;user_id:string;
  provider_session_id:string|null;subscription_id:string|null;customer_id:string|null;price_id:string|null;next_state:'active'|'inactive'|'canceled'|null;valid_until:number};
type Envelope=z.infer<typeof envelope>;
export type KnownSubscription={subscription_id:string;operation_id:string;user_id:string;customer_id:string};
type Parsed={kind:'ignored'}|{kind:'invalid'}|{kind:'event';event:BillingEvent};
const ignored:Parsed={kind:'ignored'},invalid:Parsed={kind:'invalid'};
function belongsToApp(value:unknown){
  return z.object({metadata:z.object({full_saas_operation:z.string().min(1)})}).safeParse(value).success;
}
function checkoutEvent(event:Envelope):Parsed{
  const parsed=checkout.safeParse(event.data.object);
  if(!parsed.success)return invalid;
  const data=parsed.data,expired=event.type==='checkout.session.expired';
  if(data.client_reference_id!==data.metadata.full_saas_operation||data.status!==(expired?'expired':'complete'))return invalid;
  if(expired?!!data.subscription:!data.customer||!data.subscription)return invalid;
  return {kind:'event',event:{event_id:event.id,event_at:event.created,kind:expired?'expire':'bind',operation_id:data.metadata.full_saas_operation,
    user_id:data.metadata.full_saas_user,provider_session_id:data.id,subscription_id:expired?null:data.subscription!,customer_id:expired?null:data.customer!,
    price_id:null,next_state:null,valid_until:0}};
}
type Subscription=z.infer<typeof subscription>;
type ActiveItem=z.infer<typeof item>;
function scope(data:Subscription,known:KnownSubscription|null){
  const claimed=metadata.safeParse(data.metadata);
  if(!known&&!claimed.success)return null;
  const owner=known??{operation_id:claimed.data!.full_saas_operation,user_id:claimed.data!.full_saas_user,customer_id:data.customer};
  const sameScope=claimed.success&&claimed.data.full_saas_operation===owner.operation_id&&claimed.data.full_saas_user===owner.user_id&&data.customer===owner.customer_id;
  return {owner,sameScope};
}
function currentItem(data:Subscription,config:BillingConfig,eventAt:number,now:number):ActiveItem|null{
  if(data.items.has_more||data.items.data.length!==1)return null;
  const selected=item.safeParse(data.items.data[0]);
  if(!selected.success)return null;
  const value=selected.data;
  if(value.price.id!==config.price||value.quantity!==1||value.current_period_end<=Math.max(now,eventAt)||value.current_period_end>now+billingLimits.maxPeriodSeconds)return null;
  return value;
}
function isChargeable(data:Subscription){return data.status==='active'&&data.collection_method==='charge_automatically'&&data.pause_collection===null}
function subscriptionEvent(event:Envelope,config:BillingConfig,now:number,known:KnownSubscription|null):Parsed{
  const parsed=subscription.safeParse(event.data.object);if(!parsed.success)return invalid;
  const data=parsed.data,binding=scope(data,known);if(!binding)return ignored;
  const canceled=event.type==='customer.subscription.deleted'||data.status==='canceled'||data.status==='incomplete_expired';
  const selected=currentItem(data,config,event.created,now);
  const active=!!selected&&!canceled&&binding.sameScope&&isChargeable(data);
  return {kind:'event',event:{event_id:event.id,event_at:event.created,kind:'subscription',operation_id:binding.owner.operation_id,
    user_id:binding.owner.user_id,provider_session_id:null,subscription_id:data.id,customer_id:binding.owner.customer_id,
    price_id:active?selected.price.id:null,next_state:canceled?'canceled':active?'active':'inactive',valid_until:active?selected.current_period_end:0}};
}
const subscriptionTypes=['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted'];
export function subscriptionReference(value:unknown){
  const parsed=envelope.safeParse(value);
  if(!parsed.success||!subscriptionTypes.includes(parsed.data.type))return null;
  const reference=z.object({id:stripeId('sub_')}).safeParse(parsed.data.data.object);
  return reference.success?reference.data.id:null;
}
export function parseStripeEvent(value:unknown,config:BillingConfig,now:number,known:KnownSubscription|null):Parsed{
  const parsed=envelope.safeParse(value);
  if(!parsed.success)return invalid;
  const event=parsed.data;if(event.created>now+billingLimits.signatureSeconds)return invalid;
  if(subscriptionTypes.includes(event.type))return subscriptionEvent(event,config,now,known);
  if(!belongsToApp(event.data.object))return ignored;
  if(event.type==='checkout.session.completed'||event.type==='checkout.session.expired')return checkoutEvent(event);
  return ignored;
}
