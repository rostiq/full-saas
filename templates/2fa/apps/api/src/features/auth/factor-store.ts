import { activeAccessPredicate,verifiedSessionPredicate,type VerifiedSession } from './authorization';

import { factorChallengeSeconds,factorReplaySeconds } from './factor-config';

const challengeLifetimeMs=factorChallengeSeconds*1000;
const replayLifetimeMs=factorReplaySeconds*1000;
export type FactorAccount={id:string;credential_revision:number;twoFactorEnabled:number;verified:number|null};
type Operation='setup'|'confirm'|'disable';
type Challenge={user_id:string;credential_revision:number};

export async function factorAccount(db:D1Database,id:string){
  return db.prepare(`SELECT u.id,u.credential_revision,u.twoFactorEnabled,f.verified
    FROM "user" u LEFT JOIN "twoFactor" f ON f.userId=u.id
    WHERE u.id=? AND u.emailVerified=1 AND ${activeAccessPredicate}
      AND EXISTS(SELECT 1 FROM account WHERE userId=u.id AND providerId='credential' AND password IS NOT NULL)`)
    .bind(id).first<FactorAccount>();
}
export function consistentFactor(account:FactorAccount){
  return account.twoFactorEnabled===1?account.verified===1:account.twoFactorEnabled===0&&account.verified!==1;
}
export async function lockOperation(db:D1Database,identity:VerifiedSession,revision:number,purpose:Operation){
  const operation=crypto.randomUUID();
  const result=await db.prepare(`INSERT INTO app_two_factor_operation(user_id,session_id,credential_revision,operation_id,purpose,created_at)
    SELECT u.id,s.id,u.credential_revision,?,?,? FROM "user" u JOIN session s ON s.userId=u.id
    WHERE ${verifiedSessionPredicate} AND u.credential_revision=?
    ON CONFLICT(user_id) DO NOTHING`).bind(operation,purpose,Date.now(),identity.sessionId,identity.user.id,identity.user.email,revision).run();
  return result.meta.changes===1?operation:null;
}
export async function unlockOperation(db:D1Database,userId:string,operation:string){
  await db.prepare('DELETE FROM app_two_factor_operation WHERE user_id=? AND operation_id=?').bind(userId,operation).run();
}
export async function markEnrollment(db:D1Database,account:FactorAccount,operation:string){
  const result=await db.prepare(`INSERT INTO app_two_factor_enrollment(user_id,credential_revision)
    SELECT u.id,u.credential_revision FROM "user" u JOIN app_two_factor_operation g ON g.user_id=u.id
    JOIN "twoFactor" f ON f.userId=u.id JOIN session s ON s.id=g.session_id AND s.userId=g.user_id
    WHERE julianday(s.expiresAt)>julianday('now') AND u.id=? AND u.credential_revision=? AND g.operation_id=? AND g.purpose='setup'
      AND u.twoFactorEnabled=0 AND f.verified=0 AND u.emailVerified=1 AND ${activeAccessPredicate}
    ON CONFLICT(user_id) DO UPDATE SET credential_revision=excluded.credential_revision`)
    .bind(account.id,account.credential_revision,operation).run();
  return result.meta.changes===1;
}
export async function enrollmentCurrent(db:D1Database,account:FactorAccount){
  return (await db.prepare('SELECT 1 AS allowed FROM app_two_factor_enrollment WHERE user_id=? AND credential_revision=?')
    .bind(account.id,account.credential_revision).first())?.allowed===1;
}
export async function saveChallenge(db:D1Database,account:FactorAccount,digest:string){
  const result=await db.prepare(`INSERT INTO app_two_factor_challenge(user_id,digest,credential_revision,expires_at)
    SELECT u.id,?,u.credential_revision,? FROM "user" u JOIN "twoFactor" f ON f.userId=u.id
    WHERE u.id=? AND u.credential_revision=? AND u.twoFactorEnabled=1 AND f.verified=1 AND u.emailVerified=1 AND ${activeAccessPredicate}
      AND NOT EXISTS(SELECT 1 FROM app_two_factor_operation WHERE user_id=u.id)
    ON CONFLICT(user_id) DO UPDATE SET digest=excluded.digest,credential_revision=excluded.credential_revision,expires_at=excluded.expires_at`)
    .bind(digest,Date.now()+challengeLifetimeMs,account.id,account.credential_revision).run();
  return result.meta.changes===1;
}
export async function readChallenge(db:D1Database,digest:string){
  return db.prepare(`SELECT g.user_id,g.credential_revision FROM app_two_factor_challenge g
    JOIN "user" u ON u.id=g.user_id JOIN "twoFactor" f ON f.userId=u.id
    WHERE g.digest=? AND g.expires_at>? AND g.credential_revision=u.credential_revision
      AND u.twoFactorEnabled=1 AND f.verified=1 AND u.emailVerified=1 AND ${activeAccessPredicate}
      AND NOT EXISTS(SELECT 1 FROM app_two_factor_operation WHERE user_id=u.id)`)
    .bind(digest,Date.now()).first<Challenge>();
}
export async function consumeChallenge(db:D1Database,digest:string,challenge:Challenge){
  const result=await db.prepare(`DELETE FROM app_two_factor_challenge WHERE digest=? AND user_id=? AND credential_revision=?
    AND expires_at>? AND EXISTS(SELECT 1 FROM "user" u WHERE u.id=app_two_factor_challenge.user_id
      AND u.credential_revision=app_two_factor_challenge.credential_revision AND u.twoFactorEnabled=1 AND u.emailVerified=1 AND ${activeAccessPredicate}
      AND NOT EXISTS(SELECT 1 FROM app_two_factor_operation WHERE user_id=u.id))`)
    .bind(digest,challenge.user_id,challenge.credential_revision,Date.now()).run();
  return result.meta.changes===1;
}
export async function claimTotp(db:D1Database,secret:string,userId:string,code:string){
  const encoder=new TextEncoder(),key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const bytes=new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode('full-saas:totp-replay:'+userId+':'+code)));
  const digest=Array.from(bytes,value=>value.toString(16).padStart(2,'0')).join('');
  const now=Date.now();
  // The provider validates only current + adjacent 30-second steps. Retain
  // each keyed code for 120 seconds; bounded cleanup is atomic with the claim.
  const results=await db.batch([
    db.prepare('DELETE FROM app_two_factor_replay WHERE user_id=? AND expires_at<=?').bind(userId,now),
    db.prepare('INSERT INTO app_two_factor_replay(user_id,digest,expires_at) VALUES(?,?,?) ON CONFLICT(user_id,digest) DO NOTHING').bind(userId,digest,now+replayLifetimeMs),
  ]);
  return results[1]?.meta.changes===1;
}
