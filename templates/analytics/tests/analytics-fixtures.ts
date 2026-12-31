import { expect } from 'vitest';
import { analyticsDayMs,analyticsSummarySchema,analyticsMaxCount } from '@full-saas/contracts';
import { readAnalytics,recordUsage,utcDay } from '../apps/api/src/features/analytics/store';
import { trackSuccess } from '../apps/api/src/features/analytics/routes';
import type { createApp } from '../apps/api/src/app';
import type { AuthBindings } from '../apps/api/src/features/auth/config';

export async function proveAnalytics(app:ReturnType<typeof createApp>,env:()=>AuthBindings,origin:string,admin:string,member:string){
  const request=(path:string,cookie='',headers:Record<string,string>={})=>app.request(origin+path,{headers:{Cookie:cookie,...headers}},env());
  const path='/api/app/admin/analytics';
  const read=async()=>{
    const result=await request(path,admin);
    expect(result.status).toBe(200);expect(result.headers.get('Cache-Control')).toBe('no-store');
    return analyticsSummarySchema.parse(await result.json());
  };
  const totals=(data:Awaited<ReturnType<typeof read>>)=>data.days.reduce((sum,d)=>({workspaceReads:sum.workspaceReads+d.workspaceReads,profileReads:sum.profileReads+d.profileReads,profileUpdates:sum.profileUpdates+d.profileUpdates}),{workspaceReads:0,profileReads:0,profileUpdates:0});
  const before=totals(await read());
  expect((await request(path)).status).toBe(401);
  expect((await request(path,member)).status).toBe(403);
  expect((await request(path+'?user=other',admin)).status).toBe(400);
  expect((await request(path,admin,{Origin:'https://foreign.invalid'})).status).toBe(403);
  expect((await request('/api/app/summary')).status).toBe(401);
  expect((await request('/api/app/profile',member,{Origin:'https://foreign.invalid'})).status).toBe(403);
  expect((await request('/api/app/summary',member)).status).toBe(200);
  expect((await request('/api/app/profile',member)).status).toBe(200);
  const after=totals(await read());
  expect(after).toEqual({workspaceReads:before.workspaceReads+1,profileReads:before.profileReads+1,profileUpdates:before.profileUpdates});
  expect(after.profileUpdates).toBeGreaterThan(0); // actual earlier successful profile mutation
  expect((await request(path,member)).status).toBe(403);
}

export async function proveAnalyticsStorage(db:D1Database){
  const day=utcDay(Date.now());
  await Promise.all(Array.from({length:5},()=>recordUsage(db,'workspaceReads',day*analyticsDayMs)));
  await recordUsage(db,'profileReads',(day-31)*analyticsDayMs);
  expect(await db.prepare('SELECT workspace_reads AS count FROM app_usage_daily WHERE day=?').bind(day).first()).toEqual({count:5});
  await db.prepare('UPDATE app_usage_daily SET workspace_reads=? WHERE day=?').bind(analyticsMaxCount,day).run();
  await recordUsage(db,'workspaceReads',day*analyticsDayMs);
  expect((await db.prepare('SELECT workspace_reads AS count FROM app_usage_daily WHERE day=?').bind(day).first())?.count).toBe(analyticsMaxCount);
  await expect(db.prepare('UPDATE app_usage_daily SET profile_reads=-1 WHERE day=?').bind(day).run()).rejects.toThrow();
  const fields=(await db.prepare('PRAGMA table_info(app_usage_daily)').all<{name:string}>()).results.map(row=>row.name);
  expect(fields).toEqual(['day','workspace_reads','profile_reads','profile_updates']);
  const timestamp=new Date().toISOString();
  await db.prepare('INSERT INTO session(id,expiresAt,token,createdAt,updatedAt,userId) VALUES(?,?,?,?,?,?)')
    .bind('synthetic-analytics-session',new Date(Date.now()+analyticsDayMs).toISOString(),'synthetic-analytics-token',timestamp,timestamp,'existing-admin').run();
  const actor={sessionId:'synthetic-analytics-session',user:{id:'existing-admin',name:'existing-admin',email:'existing-admin@example.invalid',emailVerified:true as const}};
  const report=await readAnalytics(db,actor);
  expect(report.status).toBe(200);
  expect(analyticsSummarySchema.parse(await report.json()).days).toEqual([{day,workspaceReads:analyticsMaxCount,profileReads:0,profileUpdates:0}]);
  await db.prepare('DELETE FROM session WHERE id=?').bind(actor.sessionId).run();
  expect((await readAnalytics(db,actor)).status).toBe(403);
  const failedDb={prepare(){throw Error('synthetic storage failure')}} as unknown as D1Database;
  const response=await trackSuccess(Promise.resolve(new Response('safe',{status:200})),{DB:failedDb},'workspaceReads');
  expect(response.status).toBe(200);expect(await response.text()).toBe('safe');
}
