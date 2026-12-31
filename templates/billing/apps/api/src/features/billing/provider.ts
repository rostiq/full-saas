import { z } from 'zod';
import { billingCheckoutUrlSchema } from '@full-saas/contracts';
import { billingLimits,stripeOrigin,stripeVersion,type BillingConfig } from './config';
import { localAuthOrigin } from '../auth/config';

export type Checkout={operation_id:string;user_id:string;price_id:string;created_at:number;expires_at:number;state:'reserved'|'created';provider_session_id:string|null};
const sessionSchema=z.object({id:z.string().regex(/^cs_test_[A-Za-z0-9]{4,256}$/u),object:z.literal('checkout.session'),livemode:z.literal(false),
  mode:z.literal('subscription'),status:z.literal('open'),client_reference_id:z.string(),expires_at:z.number().int(),url:z.string().max(4096),
  metadata:z.object({full_saas_user:z.string(),full_saas_operation:z.string()})});
async function boundedJson(response:Response):Promise<unknown>{
  const header=response.headers.get('Content-Length');
  if(header!==null&&(!/^\d+$/u.test(header)||Number(header)>billingLimits.responseBytes)){await response.body?.cancel().catch(()=>undefined);return null}
  const reader=response.body?.getReader();if(!reader)return null;
  const bytes=new Uint8Array(billingLimits.responseBytes);let total=0;
  try{
    while(true){
      const chunk=await reader.read();if(chunk.done)break;
      if(total+chunk.value.byteLength>bytes.length){await reader.cancel();return null}
      bytes.set(chunk.value,total);total+=chunk.value.byteLength;
    }
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,total)));
  }catch{return null}
  finally{reader.releaseLock()}
}
function checkoutBody(intent:Checkout){
  return new URLSearchParams({mode:'subscription','line_items[0][price]':intent.price_id,'line_items[0][quantity]':'1',
    success_url:localAuthOrigin+'/app/billing?checkout=return',cancel_url:localAuthOrigin+'/app/billing?checkout=cancel',
    client_reference_id:intent.operation_id,expires_at:String(intent.expires_at),
    'metadata[full_saas_user]':intent.user_id,'metadata[full_saas_operation]':intent.operation_id,
    'subscription_data[metadata][full_saas_user]':intent.user_id,'subscription_data[metadata][full_saas_operation]':intent.operation_id});
}
function checkoutResponse(value:unknown,intent:Checkout){
  const parsed=sessionSchema.safeParse(value);if(!parsed.success)return null;
  const data=parsed.data,link=billingCheckoutUrlSchema.safeParse(data.url);
  if(!link.success||new URL(link.data).pathname!=='/c/pay/'+data.id||data.client_reference_id!==intent.operation_id||data.metadata.full_saas_operation!==intent.operation_id
    ||data.metadata.full_saas_user!==intent.user_id||data.expires_at!==intent.expires_at)return null;
  return {id:data.id,url:link.data};
}
export async function createStripeCheckout(config:BillingConfig,intent:Checkout,transport:typeof fetch=fetch){
  if(intent.price_id!==config.price)return null;
  try{
    const response=await transport(stripeOrigin+'/v1/checkout/sessions',{method:'POST',redirect:'error',signal:AbortSignal.timeout(billingLimits.timeoutMs),
      headers:{Authorization:'Bearer '+config.key,'Content-Type':'application/x-www-form-urlencoded','Stripe-Version':stripeVersion,
        'Idempotency-Key':'full-saas-test-checkout/'+intent.operation_id},body:checkoutBody(intent)});
    if(!response.ok){await response.body?.cancel().catch(()=>undefined);return null}
    return checkoutResponse(await boundedJson(response),intent);
  }catch{return null}
}
