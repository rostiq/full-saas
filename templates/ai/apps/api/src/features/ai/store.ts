import { aiLimits,type AiAnswer } from '@full-saas/contracts';
import { verifiedSessionPredicate,type VerifiedSession } from '../auth/authorization';
import type { AiConfig } from './config';

const args=(session:VerifiedSession)=>[session.sessionId,session.user.id,session.user.email] as const;
type Usage={own_count:number;global_count:number;retained_count:number;own_busy:number;global_busy:number};
export async function readAiStatus(db:D1Database,session:VerifiedSession,config:AiConfig|null,now:number){
  const day=now-aiLimits.dayMs,cooldown=now-aiLimits.cooldownMs;
  const row=await db.prepare(`SELECT
      (SELECT count(*) FROM app_ai_run WHERE user_id=u.id AND created_at>=?) AS own_count,
      (SELECT count(*) FROM app_ai_run WHERE created_at>=?) AS global_count,
      (SELECT count(*) FROM app_ai_run) AS retained_count,
      EXISTS(SELECT 1 FROM app_ai_run WHERE user_id=u.id AND created_at>=?) AS own_busy,
      EXISTS(SELECT 1 FROM app_ai_run WHERE state IN('reserved','failed') AND lease_until>?) AS global_busy
    FROM "user" u JOIN session s ON s.userId=u.id WHERE ${verifiedSessionPredicate}`)
    .bind(day,day,cooldown,now,...args(session)).first<Usage>();
  if(!row)return null;
  if(!config)return {configured:false,model:null,remaining:0,busy:false};
  const remaining=row.retained_count>=aiLimits.retained?0:Math.max(0,Math.min(aiLimits.userDaily-row.own_count,aiLimits.globalDaily-row.global_count));
  return {configured:true,model:config.model,remaining,busy:!!row.own_busy||!!row.global_busy};
}
export async function reserveRun(db:D1Database,session:VerifiedSession,now:number){
  const id=crypto.randomUUID(),day=now-aiLimits.dayMs;
  const result=await db.prepare(`INSERT INTO app_ai_run(run_id,user_id,created_at,lease_until,state)
    SELECT ?,u.id,?,?,'reserved' FROM "user" u JOIN session s ON s.userId=u.id
    WHERE ${verifiedSessionPredicate}
      AND NOT EXISTS(SELECT 1 FROM app_ai_run WHERE user_id=u.id AND created_at>=?)
      AND NOT EXISTS(SELECT 1 FROM app_ai_run WHERE state IN('reserved','failed') AND lease_until>?)
      AND (SELECT count(*) FROM app_ai_run WHERE user_id=u.id AND created_at>=?)<?
      AND (SELECT count(*) FROM app_ai_run WHERE created_at>=?)<?
      AND (SELECT count(*) FROM app_ai_run)<?
    RETURNING run_id`).bind(id,now,now+aiLimits.leaseMs,...args(session),now-aiLimits.cooldownMs,now,day,aiLimits.userDaily,day,aiLimits.globalDaily,aiLimits.retained).first<{run_id:string}>();
  return result?.run_id===id?id:null;
}
export async function failRun(db:D1Database,id:string,userId:string,now:number){
  await db.prepare("UPDATE app_ai_run SET state='failed',finished_at=? WHERE run_id=? AND user_id=? AND state='reserved'").bind(now,id,userId).run();
}
export async function completeRun(db:D1Database,id:string,session:VerifiedSession,answer:AiAnswer,now:number){
  const row=await db.prepare(`UPDATE app_ai_run SET state='succeeded',finished_at=?,prompt_tokens=?,output_tokens=?
    WHERE run_id=? AND user_id=? AND state='reserved' AND lease_until>?
      AND EXISTS(SELECT 1 FROM session s JOIN "user" u ON u.id=s.userId WHERE ${verifiedSessionPredicate})
    RETURNING run_id`).bind(now,answer.promptTokens,answer.outputTokens,id,session.user.id,now,...args(session)).first();
  return !!row;
}
