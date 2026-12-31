import { adminUserPageSchema,adminUserSchema,defaultDirectoryQuery,directoryPageSize,type AdminDirectoryQuery,type AdminAccessUpdate } from '@full-saas/contracts';
import { verifiedSessionPredicate,type VerifiedSession } from '../auth/authorization';
import { authFailure,authReply } from '../auth/http';

export const actorQuery=`SELECT u.id FROM session s JOIN "user" u ON u.id=s.userId
  JOIN app_account_access a ON a.user_id=u.id WHERE a.role='admin' AND a.state='active' AND ${verifiedSessionPredicate}`;
const columns='u.id,u.name,u.email,u.emailVerified,a.role,a.state,a.revision';

type UserRow={id:string;name:string;email:string;emailVerified:number;role:string;state:string;revision:number};
function user(row:UserRow){return adminUserSchema.parse({id:row.id,name:row.name,email:row.email,emailVerified:row.emailVerified===1,role:row.role,state:row.state,revision:row.revision})}
export const actorArgs=(actor:VerifiedSession)=>[actor.sessionId,actor.user.id,actor.user.email] as const;

const sortKeys={id:'u.id',name:'lower(u.name)',email:'lower(u.email)'} as const;
const directionKeys={asc:{sql:'ASC',compare:'>'},desc:{sql:'DESC',compare:'<'}} as const;
type DirectoryRow=UserRow&{sort_value:string;valid_cursor:number};

export async function queryUsers(db:D1Database,actor:VerifiedSession,input:AdminDirectoryQuery){
  // Constants are selected by strict enum, not interpolated client SQL.
  // An opaque ID cursor resolves its current sort key only inside the authorized statement.
  const key=sortKeys[input.sort],direction=directionKeys[input.direction];
  const rows=await db.prepare(`WITH authorized AS (${actorQuery}), anchor AS (
    SELECT u.id,${key} AS sort_value FROM "user" u JOIN authorized ON 1=1 WHERE u.id=?
  ), page AS (
    SELECT ${columns},${key} AS sort_value FROM "user" u JOIN app_account_access a ON a.user_id=u.id
    WHERE (? IS NULL OR a.role=?) AND (? IS NULL OR a.state=?)
      AND (?='' OR instr(lower(u.name),lower(?))>0 OR instr(lower(u.email),lower(?))>0)
      AND (? IS NULL OR EXISTS(SELECT 1 FROM anchor k WHERE
        ${key}${direction.compare}k.sort_value OR (${key}=k.sort_value AND u.id${direction.compare}k.id)))
    ORDER BY sort_value ${direction.sql},u.id ${direction.sql} LIMIT ?
  ) SELECT page.*,CASE WHEN ? IS NULL OR EXISTS(SELECT 1 FROM anchor) THEN 1 ELSE 0 END AS valid_cursor
    FROM authorized LEFT JOIN page ON 1=1 ORDER BY page.sort_value ${direction.sql},page.id ${direction.sql}`)
    .bind(...actorArgs(actor),input.cursor,input.role,input.role,input.state,input.state,input.search,input.search,input.search,input.cursor,directoryPageSize+1,input.cursor).all<DirectoryRow>();
  if(rows.results.length===0)return authFailure(403);
  if(rows.results[0]?.valid_cursor!==1)return authReply(409,{error:{code:'DIRECTORY_CONFLICT',message:'Refresh the directory'}});
  const members=rows.results.filter(row=>row.id!==null).map(user);
  const users=members.slice(0,directoryPageSize);
  const nextCursor=members.length>directoryPageSize?users.at(-1)?.id??null:null;
  return authReply(200,adminUserPageSchema.parse({users,nextCursor}));
}
export function readUsers(db:D1Database,actor:VerifiedSession,cursor:string){
  return queryUsers(db,actor,{...defaultDirectoryQuery,sort:'id',cursor:cursor||null});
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
