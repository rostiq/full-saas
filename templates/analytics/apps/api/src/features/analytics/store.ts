import { analyticsDayMs,analyticsMaxCount,analyticsWindowDays,analyticsSummarySchema,type AnalyticsMetric } from '@full-saas/contracts';
import { actorQuery,actorArgs } from '../admin/store';
import type { VerifiedSession } from '../auth/authorization';
import { authFailure,authReply } from '../auth/http';

const columns={workspaceReads:'workspace_reads',profileReads:'profile_reads',profileUpdates:'profile_updates'} as const;
export const utcDay=(now:number)=>Math.floor(now/analyticsDayMs);

/** Only fixed, successful server-owned interactions. No request data or identity is stored. */
export async function recordUsage(db:D1Database,metric:AnalyticsMetric,now=Date.now()){
  const column=columns[metric];
  await db.prepare(`INSERT INTO app_usage_daily(day,${column}) VALUES(?,1)
    ON CONFLICT(day) DO UPDATE SET ${column}=MIN(?,${column}+1)`)
    .bind(utcDay(now),analyticsMaxCount).run();
}

type Row={day:number|null;workspaceReads:number|null;profileReads:number|null;profileUpdates:number|null};
export async function readAnalytics(db:D1Database,actor:VerifiedSession,now=Date.now()){
  const throughDay=utcDay(now);
  const {results}=await db.prepare(`WITH authorized AS (${actorQuery})
    SELECT d.day,d.workspace_reads AS workspaceReads,d.profile_reads AS profileReads,d.profile_updates AS profileUpdates
    FROM authorized LEFT JOIN app_usage_daily d ON d.day BETWEEN ? AND ?
    ORDER BY d.day DESC LIMIT ?`)
    .bind(...actorArgs(actor),throughDay-analyticsWindowDays+1,throughDay,analyticsWindowDays).all<Row>();
  if(!results.length)return authFailure(403);
  return authReply(200,analyticsSummarySchema.parse({throughDay,days:results.filter(row=>row.day!==null)}));
}
