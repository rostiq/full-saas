import { randomUUID } from 'node:crypto';
import { readMailQuery,claimMailQuery,completeMailQuery,listMailQuery,readReceiptQuery } from './email-store.mjs';
import { mailPayload,payloadDigest,sendMail } from './email-provider.mjs';

export const listMail=(query,config,now=Date.now())=>query(listMailQuery(config.recipient,now));
export async function readReceipt(query,config,id){
  return (await query(readReceiptQuery(id,config.recipient)))[0]??{state:'unavailable'};
}
export async function inspectMail(query,config,id,now=Date.now()){
  const mail=(await query(readMailQuery(id,config.recipient,now)))[0];
  if(!mail||!mailPayload(mail,config))return {state:'unavailable'};
  return {state:mail.state??'ready',id:mail.id,purpose:mail.purpose,expiresAt:mail.expires_at,attempts:mail.attempts??0};
}
export async function deliverMail({query,config,id,transport=fetch,clock=Date.now,makeId=randomUUID}){
  const mail=(await query(readMailQuery(id,config.recipient,clock())))[0];
  const payload=mailPayload(mail,config);
  if(!payload||!config.key)return {state:'unavailable'};
  const digest=payloadDigest(payload),operationId=makeId();
  const claimed=(await query(claimMailQuery({id,recipient:config.recipient,payloadDigest:digest,operationId,now:clock()})))[0];
  if(!claimed)return {state:'not-claimed'};
  // Re-read the live account/grant and exact payload, including any new mail
  // generated between the initial read and the atomic claim.
  const current=(await query(readMailQuery(id,config.recipient,clock())))[0],currentPayload=mailPayload(current,config);
  const result=currentPayload&&payloadDigest(currentPayload)===digest?await sendMail(payload,config,id,transport):{state:'rejected',providerId:null};
  const completed=(await query(completeMailQuery({id,operationId,...result,now:clock()})))[0];
  return completed?{state:completed.state,attempts:completed.attempts}:{state:'uncertain'};
}
