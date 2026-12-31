import { z } from 'zod';
import { aiAnswerSchema,aiLimits,type AiAnswer } from '@full-saas/contracts';
import { localModelOrigin,providerLimits,type AiConfig } from './config';

const tagList=z.object({models:z.array(z.unknown()).max(providerLimits.models)});
const localTag=z.object({name:z.string(),model:z.string(),digest:z.string(),size:z.number().int().positive(),details:z.object({format:z.literal('gguf')}),
  remote_model:z.unknown().optional(),remote_host:z.unknown().optional()});
const resultSchema=z.object({model:z.string(),done:z.literal(true),message:z.object({role:z.literal('assistant'),content:z.string(),
  tool_calls:z.array(z.unknown()).optional()}),prompt_eval_count:z.number().int(),eval_count:z.number().int()});
function validResponse(response:Response,limit:number){
  const header=response.headers.get('Content-Length');
  return response.ok&&(header===null||/^\d+$/u.test(header)&&Number(header)<=limit);
}
async function boundedJson(response:Response,limit:number):Promise<unknown>{
  if(!validResponse(response,limit)){await response.body?.cancel().catch(()=>undefined);return null}
  const reader=response.body?.getReader();if(!reader)return null;
  const bytes=new Uint8Array(limit);let total=0;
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
function installedTag(value:unknown,config:AiConfig){
  const parsed=localTag.safeParse(value);
  if(!parsed.success)return false;
  const tag=parsed.data;
  return tag.name===config.model&&tag.model===config.model&&tag.digest===config.digest&&tag.remote_model==null&&tag.remote_host==null;
}
async function verifyLocalTag(config:AiConfig,transport:typeof fetch){
  const response=await transport(localModelOrigin+'/api/tags',{method:'GET',redirect:'error',signal:AbortSignal.timeout(providerLimits.tagsTimeoutMs)});
  const parsed=tagList.safeParse(await boundedJson(response,providerLimits.tagsBytes));
  return parsed.success&&parsed.data.models.filter(tag=>installedTag(tag,config)).length===1;
}
function answer(value:unknown,config:AiConfig):AiAnswer|null{
  const parsed=resultSchema.safeParse(value);if(!parsed.success)return null;
  const data=parsed.data;
  if(data.model!==config.model||(data.message.tool_calls?.length??0)>0)return null;
  const response=aiAnswerSchema.safeParse({text:data.message.content.trim(),promptTokens:data.prompt_eval_count,outputTokens:data.eval_count});
  return response.success?response.data:null;
}
export async function generateLocalAnswer(config:AiConfig,prompt:string,transport:typeof fetch=fetch):Promise<AiAnswer|null>{
  try{
    if(!await verifyLocalTag(config,transport))return null;
    const response=await transport(localModelOrigin+'/api/chat',{method:'POST',redirect:'error',signal:AbortSignal.timeout(providerLimits.chatTimeoutMs),
      headers:{'Content-Type':'application/json'},body:JSON.stringify({model:config.model,messages:[{role:'user',content:prompt}],stream:false,think:false,keep_alive:0,
        options:{num_ctx:aiLimits.contextTokens,num_predict:aiLimits.outputTokens}})});
    return answer(await boundedJson(response,providerLimits.answerBytes),config);
  }catch{return null}
}
