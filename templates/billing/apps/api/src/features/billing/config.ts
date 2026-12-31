import type { AuthBindings } from '../auth/config';
export const stripeVersion='2026-12-16.endive';
export const stripeOrigin='https://api.stripe.com';
export const billingLimits={checkoutSeconds:3600,signatureSeconds:300,bodyBytes:64*1024,responseBytes:64*1024,timeoutMs:10_000,checkouts:500,perUserDaily:5,events:2000,maxPeriodSeconds:366*86400,daySeconds:86400} as const;
export type BillingBindings=AuthBindings&{FULL_SAAS_BILLING_MODE?:string;STRIPE_TEST_SECRET_KEY?:string;STRIPE_TEST_PRICE_ID?:string;STRIPE_TEST_WEBHOOK_SECRET?:string};
export type BillingConfig={key:string;price:string;webhookSecret:string};
const testKey=(value:string|undefined):value is string=>typeof value==='string'&&/^(?:sk|rk)_test_[A-Za-z0-9_]{8,192}$/u.test(value);
const testPrice=(value:string|undefined):value is string=>typeof value==='string'&&/^price_[A-Za-z0-9]{4,128}$/u.test(value);
const signingKey=(value:string|undefined):value is string=>typeof value==='string'&&/^whsec_[A-Za-z0-9_-]{8,192}$/u.test(value);
export function billingConfig(env:BillingBindings|undefined):BillingConfig|null{
  const key=env?.STRIPE_TEST_SECRET_KEY,price=env?.STRIPE_TEST_PRICE_ID,webhookSecret=env?.STRIPE_TEST_WEBHOOK_SECRET;
  if(env?.FULL_SAAS_AUTH_MODE!=='local'||env.FULL_SAAS_BILLING_MODE!=='stripe-test-local')return null;
  if(!testKey(key)||!testPrice(price)||!signingKey(webhookSecret))return null;
  return {key,price,webhookSecret};
}
export const nowSeconds=()=>Math.floor(Date.now()/1000);
