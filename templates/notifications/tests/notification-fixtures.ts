import { expect } from 'vitest';
import type { AuthIdentity } from '@full-saas/contracts';
import { readNotifications,markNotificationRead } from '../apps/api/src/features/notifications/store';

export async function captureNotificationSessions(db:D1Database,accounts:readonly {user:AuthIdentity}[]){
  const ids=new Map<string,string>();
  for(const account of accounts){
    const row=await db.prepare('SELECT id FROM session WHERE userId=? LIMIT 1').bind(account.user.id).first<{id:string}>();
    if(!row)throw Error('Missing synthetic session before suspension');
    ids.set(account.user.id,row.id);
  }
  return ids;
}
export async function proveRevokedNotificationStores(db:D1Database,user:AuthIdentity,ids:ReadonlyMap<string,string>,firstWon:boolean,firstId:string,secondId:string){
  const sessionId=ids.get(user.id);
  if(!sessionId)throw Error('Missing previously verified synthetic session');
  const stale={user,sessionId},suspensionId=firstWon?firstId:secondId;
  // Simulate provider validation completing just before persisted revocation.
  expect((await readNotifications(db,stale,null)).status).toBe(401);
  expect((await markNotificationRead(db,stale,suspensionId)).status).toBe(401);
  expect((await db.prepare('SELECT count(*) AS n FROM app_notification_read WHERE operation_id=?').bind(suspensionId).first())?.n).toBe(0);
}
