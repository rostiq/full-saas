import { profileUpdateSchema,type ProfileUpdate } from '@full-saas/contracts';
import { localAuthConfig,type AuthBindings } from '../auth/config';
import { authFailure,authReply,readAuthJson,trustedMutation,trustedRead } from '../auth/http';
import { createLocalAuthProvider } from '../auth/provider';
import { verifiedSession,verifiedSessionPredicate,type VerifiedSession } from '../auth/authorization';
import { storedProfile,type ProfileRow } from './model';

const columns='u.id,u.name,u.email,u.emailVerified,u.profile_revision,u.preferred_locale,u.preferred_theme';
async function readProfile(db:D1Database,session:VerifiedSession){
  return db.prepare(`SELECT ${columns} FROM "user" u JOIN session s ON s.userId=u.id WHERE ${verifiedSessionPredicate}`)
    .bind(session.sessionId,session.user.id,session.user.email).first<ProfileRow>();
}
async function updateProfile(db:D1Database,session:VerifiedSession,input:ProfileUpdate){
  // App settings and display name are one compare-and-swap on the identity row.
  // Exact persisted current session guard is part of the UPDATE itself.
  const row=await db.prepare(`UPDATE "user" SET name=?,preferred_locale=?,preferred_theme=?,updatedAt=?,profile_revision=profile_revision+1
    WHERE id=? AND profile_revision=? AND EXISTS(SELECT 1 FROM session s JOIN "user" u ON u.id=s.userId WHERE ${verifiedSessionPredicate})
    RETURNING id,name,email,emailVerified,profile_revision,preferred_locale,preferred_theme`)
    .bind(input.name,input.locale,input.theme,new Date().toISOString(),session.user.id,input.expectedRevision,
      session.sessionId,session.user.id,session.user.email).first<ProfileRow>();
  if(row)return authReply(200,storedProfile(row));
  return await readProfile(db,session)?authFailure(409):authFailure(401);
}
async function parseUpdate(request:Request){
  const body=await readAuthJson(request);
  if(!body.ok)return {ok:false as const,status:body.status};
  const parsed=profileUpdateSchema.safeParse(body.body);
  return parsed.success?{ok:true as const,data:parsed.data}:{ok:false as const,status:400 as const};
}
export async function profileRoute(request:Request,env:AuthBindings|undefined){
  const mutation=request.method==='POST';
  if(!mutation&&request.method!=='GET')return authFailure(405);
  if(mutation?!trustedMutation(request):!trustedRead(request))return authFailure(403);
  const config=localAuthConfig(env,request);
  if(!config)return authFailure(503);
  try{
    let update:ProfileUpdate|null=null;
    if(mutation){
      const parsed=await parseUpdate(request);
      if(!parsed.ok)return authFailure(parsed.status);
      update=parsed.data;
    }
    const session=await verifiedSession(createLocalAuthProvider(config),request);
    if(!session)return authFailure(401);
    if(update)return await updateProfile(config.db,session,update);
    const row=await readProfile(config.db,session);
    return row?authReply(200,storedProfile(row)):authFailure(401);
  }catch{return authFailure(503)}
}
