import { notificationPageSchema,notificationReceiptSchema,notificationPageSize } from '@full-saas/contracts';
import { verifiedSessionPredicate,type VerifiedSession } from '../auth/authorization';
import { authReply,authFailure } from '../auth/http';

const viewer=`SELECT u.id AS user_id FROM session s JOIN "user" u ON u.id=s.userId WHERE ${verifiedSessionPredicate}`;
const bindViewer=(session:VerifiedSession)=>[session.sessionId,session.user.id,session.user.email] as const;
type Row={cursor_valid:number;id:string|null;previousRole:string|null;nextRole:string|null;previousState:string|null;nextState:string|null;occurredAt:number|null;readAt:number|null};

export async function readNotifications(db:D1Database,session:VerifiedSession,cursor:string|null){
  const key=cursor??'';
  // The cursor is resolved only against this viewer's own immutable events.
  // A LEFT JOIN preserves the signed-in sentinel even for an empty page.
  const {results}=await db.prepare(`WITH viewer AS (${viewer}), anchor AS (
     SELECT a.occurred_at,a.operation_id FROM app_access_audit a JOIN viewer v ON v.user_id=a.target_user_id WHERE a.operation_id=?
   ) SELECT CASE WHEN ?='' OR EXISTS(SELECT 1 FROM anchor) THEN 1 ELSE 0 END AS cursor_valid,
     a.operation_id AS id,a.previous_role AS previousRole,a.next_role AS nextRole,
     a.previous_state AS previousState,a.next_state AS nextState,a.occurred_at AS occurredAt,r.read_at AS readAt
   FROM viewer v LEFT JOIN app_access_audit a ON a.target_user_id=v.user_id AND (?='' OR EXISTS(
     SELECT 1 FROM anchor z WHERE a.occurred_at<z.occurred_at OR (a.occurred_at=z.occurred_at AND a.operation_id<z.operation_id)))
   LEFT JOIN app_notification_read r ON r.operation_id=a.operation_id
   ORDER BY a.occurred_at DESC,a.operation_id DESC LIMIT ?`)
    .bind(...bindViewer(session),key,key,key,notificationPageSize+1).all<Row>();
  if(!results.length)return authFailure(401);
  if(results[0]?.cursor_valid!==1)return authFailure(400);
  const records=results.filter(row=>row.id!==null);
  const items=records.slice(0,notificationPageSize).map(({id,previousRole,nextRole,previousState,nextState,occurredAt,readAt})=>({id,previousRole,nextRole,previousState,nextState,occurredAt,readAt}));
  const nextCursor=records.length>notificationPageSize?items.at(-1)?.id??null:null;
  return authReply(200,notificationPageSchema.parse({items,nextCursor}));
}
export async function markNotificationRead(db:D1Database,session:VerifiedSession,id:string){
  // Authorization and the specific target event are in the same write. A
  // repeated request cannot change the immutable original receipt.
  await db.prepare(`INSERT INTO app_notification_read(operation_id,read_at)
    SELECT a.operation_id,CAST(unixepoch('subsec')*1000 AS INTEGER)
    FROM app_access_audit a JOIN "user" u ON u.id=a.target_user_id JOIN session s ON s.userId=u.id
    WHERE a.operation_id=? AND ${verifiedSessionPredicate} ON CONFLICT(operation_id) DO NOTHING`)
    .bind(id,...bindViewer(session)).run();
  const row=await db.prepare(`WITH viewer AS (${viewer})
    SELECT a.operation_id AS id,r.read_at AS readAt FROM viewer v
    LEFT JOIN app_access_audit a ON a.target_user_id=v.user_id AND a.operation_id=?
    LEFT JOIN app_notification_read r ON r.operation_id=a.operation_id`)
    .bind(...bindViewer(session),id).first<{id:string|null;readAt:number|null}>();
  if(!row)return authFailure(401);
  if(row.id===null)return authFailure(404);
  return row.readAt===null?authFailure(503):authReply(200,notificationReceiptSchema.parse(row));
}
