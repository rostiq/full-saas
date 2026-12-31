import { workspaceSummarySchema } from '@full-saas/contracts';
import { localAuthConfig,type AuthBindings } from '../auth/config';
import { authFailure,authReply,trustedRead } from '../auth/http';
import { createLocalAuthProvider } from '../auth/provider';
import { verifiedSession,verifiedSessionPredicate } from '../auth/authorization';
import { storedPreferences,type PreferenceRow } from '../profile/model';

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
    const row=await config.db.prepare(`SELECT EXISTS(SELECT 1 FROM app_metadata WHERE id=1) AS ready,u.preferred_locale,u.preferred_theme,u.name,a.role='admin' AS can_admin
      FROM session s JOIN "user" u ON u.id=s.userId JOIN app_account_access a ON a.user_id=u.id WHERE ${verifiedSessionPredicate}`)
      .bind(session.sessionId,session.user.id,session.user.email).first<PreferenceRow&{ready:number;name:string;can_admin:number}>();
    if(!row)return authFailure(401);
    const health={status:row.ready===1?'ready':'degraded',api:'up',database:row.ready===1?'up':'down'};
    return authReply(200,workspaceSummarySchema.parse({user:{...session.user,name:row.name},health,preferences:storedPreferences(row),canAdmin:row.can_admin===1}));
  }catch{return authFailure(503)}
}
