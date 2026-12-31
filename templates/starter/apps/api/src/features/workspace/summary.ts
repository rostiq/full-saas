import { workspaceSummarySchema } from '@full-saas/contracts';
import { localAuthConfig,localAuthOrigin,type AuthBindings } from '../auth/config';
import { authFailure,authReply } from '../auth/http';
import { createLocalAuthProvider } from '../auth/provider';
import { verifiedSession,verifiedSessionPredicate } from '../auth/authorization';

function trustedRead(request:Request){
  const origin=request.headers.get('Origin'),site=request.headers.get('Sec-Fetch-Site');
  return (origin===null||origin===localAuthOrigin)&&(site===null||site==='same-origin');
}
/** This private readiness read verifies a fresh provider session, then requires
 * the exact unexpired persisted session in the SAME SELECT as readiness data. */
export async function workspaceSummary(request:Request,env:AuthBindings|undefined){
  if(request.method!=='GET')return authFailure(405);
  if(!trustedRead(request))return authFailure(403);
  const config=localAuthConfig(env,request);
  if(!config)return authFailure(503);
  try{
    const session=await verifiedSession(createLocalAuthProvider(config),request);
    if(!session)return authFailure(401);
    const row=await config.db.prepare(`SELECT EXISTS(SELECT 1 FROM app_metadata WHERE id=1) AS ready
      FROM session s JOIN "user" u ON u.id=s.userId WHERE ${verifiedSessionPredicate}`)
      .bind(session.sessionId,session.user.id,session.user.email).first<{ready:number}>();
    if(!row)return authFailure(401);
    const health={status:row.ready===1?'ready':'degraded',api:'up',database:row.ready===1?'up':'down'};
    return authReply(200,workspaceSummarySchema.parse({user:session.user,health}));
  }catch{return authFailure(503)}
}
