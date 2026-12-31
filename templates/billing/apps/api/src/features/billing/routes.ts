import { z } from 'zod';
import { localAuthConfig } from '../auth/config';
import { authFailure,authReply,readAuthJson,readJsonBytes,trustedMutation,trustedRead } from '../auth/http';
import { createLocalAuthProvider } from '../auth/provider';
import { verifiedSession,type VerifiedSession } from '../auth/authorization';
import { billingConfig,billingLimits,nowSeconds,type BillingBindings,type BillingConfig } from './config';
import { createStripeCheckout } from './provider';
import { eventDigest,signedStripeBody } from './signature';
import { parseStripeEvent,subscriptionReference } from './event';
import { completeCheckout,knownSubscription,readBilling,recordEvent,reserveCheckout } from './store';

const checkoutInput=z.object({}).strict();
async function checkout(db:D1Database,session:VerifiedSession,config:BillingConfig,request:Request,transport:typeof fetch){
  const input=await readAuthJson(request);
  if(!input.ok)return authFailure(input.status);
  if(!checkoutInput.safeParse(input.body).success)return authFailure(400);
  const intent=await reserveCheckout(db,session,config,nowSeconds());
  if(!intent)return authFailure(409);
  const created=await createStripeCheckout(config,intent,transport);
  if(!created)return authFailure(503);
  if(!await completeCheckout(db,session,intent,created.id,nowSeconds()))return authFailure(409);
  return authReply(200,{url:created.url});
}
async function webhook(db:D1Database,config:BillingConfig,request:Request){
  if(request.method!=='POST')return authFailure(405);
  const raw=await readJsonBytes(request,billingLimits.bodyBytes);
  if(!raw.ok)return authFailure(raw.status);
  const now=nowSeconds();
  if(!await signedStripeBody(config.webhookSecret,request.headers.get('Stripe-Signature'),raw.bytes,now))return authFailure(401);
  let value:unknown;try{value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw.bytes))}catch{return authFailure(400)}
  const reference=subscriptionReference(value);
  const parsed=parseStripeEvent(value,config,now,reference?await knownSubscription(db,reference):null);
  if(parsed.kind==='invalid')return authFailure(400);
  if(parsed.kind==='ignored')return authReply(200,{received:true});
  const result=await recordEvent(db,parsed.event,await eventDigest(raw.bytes),now);
  return result==='accepted'?authReply(200,{received:true}):authFailure(result==='conflict'?409:503);
}
async function userBilling(request:Request,env:BillingBindings|undefined,transport:typeof fetch){
  const mutation=request.method==='POST';
  if(!mutation&&request.method!=='GET')return authFailure(405);
  if(mutation?!trustedMutation(request):!trustedRead(request))return authFailure(403);
  const auth=localAuthConfig(env,request);
  if(!auth)return authFailure(503);
  const session=await verifiedSession(createLocalAuthProvider(auth),request);
  if(!session)return authFailure(401);
  const config=billingConfig(env);
  if(mutation)return config?checkout(auth.db,session,config,request,transport):authFailure(404);
  const status=await readBilling(auth.db,session,config,nowSeconds());
  return status?authReply(200,status):authFailure(401);
}
export async function billingRoute(request:Request,env:BillingBindings|undefined,transport:typeof fetch=fetch){
  try{
    if(new URL(request.url).pathname==='/api/billing/webhook'){
      const auth=localAuthConfig(env,request),config=billingConfig(env);
      return auth&&config?await webhook(auth.db,config,request):authFailure(404);
    }
    return await userBilling(request,env,transport);
  }catch{return authFailure(503)}
}
