import { webhookEventSchema } from '@full-saas/contracts';
import { localAuthConfig,type AuthBindings } from '../auth/config';
import { readJsonBytes,trustedRead } from '../auth/http';
import { createLocalAuthProvider } from '../auth/provider';
import { verifiedSession } from '../auth/authorization';
import { signedHeaders,webhookSecret,verifySignature,webhookDigest } from './signature';
import { acceptEvent,listReceipts,webhookFailure } from './store';

export type WebhookBindings=AuthBindings&{FULL_SAAS_WEBHOOK_SECRET?:string};
const webhookBodyLimit=4096;
function browserHeaders(request:Request){
  return ['Cookie','Authorization','Origin','Sec-Fetch-Site'].some(name=>request.headers.has(name));
}
function parseEvent(bytes:Uint8Array<ArrayBuffer>){
  try{return webhookEventSchema.safeParse(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)))}
  catch{return null}
}
async function signedDelivery(request:Request,db:D1Database,secret:string){
  const headers=signedHeaders(request,Date.now());
  if(!headers)return webhookFailure(401,'INVALID_SIGNATURE');
  const body=await readJsonBytes(request,webhookBodyLimit);
  if(!body.ok)return webhookFailure(body.status,'INVALID_BODY');
  if(!await verifySignature(secret,headers.timestamp,headers.digest,body.bytes)||!signedHeaders(request,Date.now()))return webhookFailure(401,'INVALID_SIGNATURE');
  const parsed=parseEvent(body.bytes);
  if(!parsed?.success)return webhookFailure(400,'INVALID_EVENT');
  return await acceptEvent(db,parsed.data,await webhookDigest(body.bytes),Date.now());
}
export async function receiveWebhook(request:Request,env:WebhookBindings|undefined){
  const config=localAuthConfig(env,request),secret=webhookSecret(env?.FULL_SAAS_WEBHOOK_SECRET,env?.BETTER_AUTH_SECRET);
  if(!config||!secret)return webhookFailure(404,'NOT_FOUND');
  if(request.method!=='POST')return webhookFailure(405,'METHOD_NOT_ALLOWED');
  if(new URL(request.url).search||browserHeaders(request))return webhookFailure(400,'INVALID_INPUT');
  try{return await signedDelivery(request,config.db,secret)}
  catch{return webhookFailure(503,'WEBHOOK_UNAVAILABLE')}
}
export async function webhookAdminRoute(request:Request,env:WebhookBindings|undefined){
  if(request.method!=='GET')return webhookFailure(405,'METHOD_NOT_ALLOWED');
  if(new URL(request.url).search||!trustedRead(request))return webhookFailure(403,'FORBIDDEN');
  const config=localAuthConfig(env,request);
  if(!config)return webhookFailure(503,'WEBHOOK_UNAVAILABLE');
  try{
    const actor=await verifiedSession(createLocalAuthProvider(config),request);
    return actor?await listReceipts(config.db,actor):webhookFailure(401,'UNAUTHENTICATED');
  }catch{return webhookFailure(503,'WEBHOOK_UNAVAILABLE')}
}
