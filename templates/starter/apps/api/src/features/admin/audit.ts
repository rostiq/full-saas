import { adminAuditPageSchema,auditPageSize,type AdminAuditEntry } from '@full-saas/contracts';
import type { VerifiedSession } from '../auth/authorization';
import { authFailure,authReply } from '../auth/http';
import { actorArgs,actorQuery } from './store';

type AuditRow=AdminAuditEntry&{valid_cursor:number};
export async function readAuditPage(db:D1Database,actor:VerifiedSession,cursor:string|null){
  // The immutable cursor resolves only inside the same authorized statement.
  // Use a row-value range against the chronological index for deep pages.
  const range=cursor===null?'':'AND (occurred_at,operation_id)<(SELECT occurred_at,operation_id FROM anchor)';
  const rows=await db.prepare(`WITH authorized AS (${actorQuery}), anchor AS (
    SELECT occurred_at,operation_id FROM app_access_audit WHERE operation_id=? AND EXISTS(SELECT 1 FROM authorized)
  ), page AS (
    SELECT operation_id AS id,actor_user_id AS actorId,target_user_id AS targetId,
      previous_role AS previousRole,next_role AS nextRole,previous_state AS previousState,next_state AS nextState,
      previous_revision AS previousRevision,next_revision AS nextRevision,occurred_at AS occurredAt
    FROM app_access_audit WHERE EXISTS(SELECT 1 FROM authorized) ${range}
    ORDER BY occurred_at DESC,operation_id DESC LIMIT ?
  ) SELECT page.*,CASE WHEN ? IS NULL OR EXISTS(SELECT 1 FROM anchor) THEN 1 ELSE 0 END AS valid_cursor
    FROM authorized LEFT JOIN page ON 1=1 ORDER BY page.occurredAt DESC,page.id DESC`)
    .bind(...actorArgs(actor),cursor,auditPageSize+1,cursor).all<AuditRow>();
  if(rows.results.length===0)return authFailure(403);
  if(rows.results[0]?.valid_cursor!==1)return authFailure(409);
  const entries=rows.results.flatMap(({valid_cursor,...entry})=>valid_cursor===1&&entry.id!==null?[entry]:[]);
  const items=entries.slice(0,auditPageSize);
  return authReply(200,adminAuditPageSchema.parse({items,nextCursor:entries.length>auditPageSize?items.at(-1)?.id??null:null}));
}
