import { adminUserPageSchema,adminUserSchema,type AdminAccessUpdate } from '@full-saas/contracts';
import { verifiedSessionPredicate,type VerifiedSession } from '../auth/authorization';
import { authFailure,authReply } from '../auth/http';

const actorQuery=`SELECT u.id FROM session s JOIN "user" u ON u.id=s.userId
  JOIN app_account_access a ON a.user_id=u.id WHERE a.role='admin' AND a.state='active' AND ${verifiedSessionPredicate}`;
const columns='u.id,u.name,u.email,u.emailVerified,a.role,a.state,a.revision';
const pageSize=25;
type UserRow={id:string;name:string;email:string;emailVerified:number;role:string;state:string;revision:number};
function user(row:UserRow){return adminUserSchema.parse({...row,emailVerified:row.emailVerified===1})}
const actorArgs=(actor:VerifiedSession)=>[actor.sessionId,actor.user.id,actor.user.email] as const;

export async function readUsers(db:D1Database,actor:VerifiedSession,cursor:string){
  // Even an empty result has one sentinel if the exact actor remains authorized.
  const rows=await db.prepare(`WITH authorized AS (${actorQuery}), page AS (
    SELECT ${columns} FROM "user" u JOIN app_account_access a ON a.user_id=u.id
    WHERE u.id>? ORDER BY u.id LIMIT ?
  ) SELECT page.* FROM authorized LEFT JOIN page ON 1=1 ORDER BY page.id`)
    .bind(...actorArgs(actor),cursor,pageSize+1).all<UserRow>();
  if(rows.results.length===0)return authFailure(403);
  const members=rows.results.filter(row=>row.id!==null).map(user);
  const users=members.slice(0,pageSize);
  const nextCursor=members.length>pageSize?users.at(-1)?.id??null:null;
  return authReply(200,adminUserPageSchema.parse({users,nextCursor}));
}
async function actorAllowed(db:D1Database,actor:VerifiedSession){
  return await db.prepare(actorQuery).bind(...actorArgs(actor)).first()!==null;
}
async function receipt(db:D1Database,actor:VerifiedSession,input:AdminAccessUpdate){
  const row=await db.prepare(`SELECT ${columns} FROM app_access_audit audit
    JOIN "user" u ON u.id=audit.target_user_id JOIN app_account_access a ON a.user_id=u.id
    WHERE audit.operation_id=? AND audit.actor_user_id=? AND audit.target_user_id=?
      AND audit.previous_revision=? AND audit.next_role=? AND audit.next_state=?
      AND a.revision=audit.next_revision AND EXISTS(${actorQuery})`)
    .bind(input.operationId,actor.user.id,input.userId,input.expectedRevision,input.role,input.state,...actorArgs(actor)).first<UserRow>();
  return row?authReply(200,user(row)):null;
}
export async function changeAccess(db:D1Database,actor:VerifiedSession,input:AdminAccessUpdate){
  if(input.userId===actor.user.id)return authFailure(403);
  // Exact actor session, actor role, target revision, and verified grant target are one write.
  // D1 triggers write immutable audit and revoke sessions atomically.
  await db.prepare(`UPDATE app_account_access SET role=?,state=?,revision=revision+1,
    last_operation_id=?,last_actor_user_id=? WHERE user_id=? AND revision=?
    AND (role<>? OR state<>?) AND NOT EXISTS(SELECT 1 FROM app_access_audit WHERE operation_id=?)
    AND EXISTS(${actorQuery})
    AND (NOT (?='admin' AND ?='active') OR EXISTS(
      SELECT 1 FROM "user" WHERE id=app_account_access.user_id AND emailVerified=1))`)
    .bind(input.role,input.state,input.operationId,actor.user.id,input.userId,input.expectedRevision,
      input.role,input.state,input.operationId,...actorArgs(actor),input.role,input.state).run();
  const exact=await receipt(db,actor,input);
  if(exact)return exact;
  return await actorAllowed(db,actor)?authReply(409,{error:{code:'ACCESS_CONFLICT',message:'Access transition could not be completed'}}):authFailure(403);
}
