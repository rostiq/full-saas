import { aiPromptSchema } from '@full-saas/contracts';
import { localAuthConfig } from '../auth/config';
import { authFailure,authReply,readAuthJson,trustedMutation,trustedRead } from '../auth/http';
import { createLocalAuthProvider } from '../auth/provider';
import { verifiedSession,type VerifiedSession } from '../auth/authorization';
import { aiConfig,type AiBindings,type AiConfig } from './config';
import { generateLocalAnswer } from './provider';
import { completeRun,failRun,readAiStatus,reserveRun } from './store';

async function infer(db:D1Database,session:VerifiedSession,config:AiConfig,request:Request,transport:typeof fetch){
  const input=await readAuthJson(request);if(!input.ok)return authFailure(input.status);
  const parsed=aiPromptSchema.safeParse(input.body);if(!parsed.success)return authFailure(400);
  const id=await reserveRun(db,session,Date.now());
  if(!id)return await readAiStatus(db,session,config,Date.now())?authFailure(429):authFailure(401);
  try{
    const answer=await generateLocalAnswer(config,parsed.data.prompt,transport);
    if(!answer){await failRun(db,id,session.user.id,Date.now());return authFailure(503)}
    if(!await completeRun(db,id,session,answer,Date.now())){await failRun(db,id,session.user.id,Date.now());return authFailure(401)}
    return authReply(200,answer);
  }catch{await failRun(db,id,session.user.id,Date.now()).catch(()=>undefined);return authFailure(503)}
}
export async function aiRoute(request:Request,env:AiBindings|undefined,transport:typeof fetch=fetch){
  const mutation=request.method==='POST';
  if(!mutation&&request.method!=='GET')return authFailure(405);
  if(mutation?!trustedMutation(request):!trustedRead(request))return authFailure(403);
  const auth=localAuthConfig(env,request);if(!auth)return authFailure(503);
  try{
    const session=await verifiedSession(createLocalAuthProvider(auth),request);if(!session)return authFailure(401);
    const config=aiConfig(env);
    if(mutation)return config?await infer(auth.db,session,config,request,transport):authFailure(404);
    const status=await readAiStatus(auth.db,session,config,Date.now());
    return status?authReply(200,status):authFailure(401);
  }catch{return authFailure(503)}
}
