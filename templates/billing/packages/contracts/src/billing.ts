import { z } from 'zod';
export const billingStatusSchema=z.object({configured:z.boolean(),testMode:z.literal(true),state:z.enum(['unavailable','none','checkout_pending','active','inactive','conflict','canceled']),entitled:z.boolean(),canCheckout:z.boolean()}).strict();
export const billingCheckoutUrlSchema=z.url().max(4096).refine(value=>{
  const url=new URL(value);return url.origin==='https://checkout.stripe.com'&&!url.username&&!url.password&&/^\/c\/pay\/cs_test_[A-Za-z0-9]{4,256}$/u.test(url.pathname);
});
export const billingCheckoutSchema=z.object({url:billingCheckoutUrlSchema}).strict();
export type BillingStatus=z.infer<typeof billingStatusSchema>;
