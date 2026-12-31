import { localAuthOrigin,mailLifetimeSeconds } from './config';

type ResetMail={user:{id:string;email:string;emailVerified:boolean};url:string;token:string};
type Claim={user_id:string;operation_id:string};
const digest=async(token:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');

/** Issue at most one live grant per verified credential. The local outbox is
 * populated only when the same atomic batch created this exact grant. */
export async function issueRecovery(db:D1Database,{user,url,token}:ResetMail){
  if(!user.emailVerified)return;
  const link=new URL(url);
  if(link.origin!==localAuthOrigin||link.pathname!=='/api/auth/reset-password/'+token)throw Error('Invalid recovery URL');
  const operation=crypto.randomUUID(),now=Date.now(),expiry=now+mailLifetimeSeconds*1000;
  // Only the local mailbox carries the raw token. It does not visit a GET API.
  const destination=new URL('/',localAuthOrigin);destination.hash=new URLSearchParams({reset:token}).toString();
  await db.batch([
    db.prepare(`INSERT INTO auth_recovery_grant(user_id,operation_id,token_digest,credential_revision,expires_at,state)
      SELECT u.id,?,?,u.credential_revision,?,'pending' FROM "user" u
      JOIN account a ON a.userId=u.id AND a.providerId='credential' AND a.accountId=u.id
      WHERE u.id=? AND u.email=? AND u.emailVerified=1 AND a.password IS NOT NULL
      ON CONFLICT(user_id) DO UPDATE SET operation_id=excluded.operation_id,token_digest=excluded.token_digest,
        credential_revision=excluded.credential_revision,expires_at=excluded.expires_at,state='pending'
      WHERE auth_recovery_grant.expires_at<=? OR auth_recovery_grant.state='consumed'`)
      .bind(operation,await digest(token),expiry,user.id,user.email,now),
    db.prepare(`INSERT INTO auth_local_mail(id,recipient,purpose,url,created_at,expires_at)
      SELECT ?,?,'reset_password',?,?,? WHERE EXISTS
      (SELECT 1 FROM auth_recovery_grant WHERE user_id=? AND operation_id=? AND state='pending')`)
      .bind(operation,user.email,destination.href,now,expiry,user.id,operation),
  ]);
}

/** One atomic claim for a specific current credential revision. Expiry never
 * authorizes a late write: the D1 account trigger binds the exact operation. */
export async function claimRecovery(db:D1Database,token:string):Promise<Claim|null>{
  return db.prepare(`UPDATE auth_recovery_grant SET state='claimed'
    WHERE token_digest=? AND state='pending' AND expires_at>?
      AND EXISTS(SELECT 1 FROM "user" u JOIN account a ON a.userId=u.id
        AND a.providerId='credential' AND a.accountId=u.id
        WHERE u.id=auth_recovery_grant.user_id AND u.emailVerified=1 AND a.password IS NOT NULL
          AND u.credential_revision=auth_recovery_grant.credential_revision)
    RETURNING user_id,operation_id`).bind(await digest(token),Date.now()).first<Claim>();
}
export async function completedRecovery(db:D1Database,claim:Claim){
  return Boolean(await db.prepare(`SELECT 1 FROM auth_recovery_grant g JOIN account a ON a.userId=g.user_id
    WHERE g.user_id=? AND g.operation_id=? AND g.state='consumed'
      AND a.providerId='credential' AND a.accountId=g.user_id AND a.recovery_operation_id=g.operation_id`)
    .bind(claim.user_id,claim.operation_id).first());
}
export type RecoveryClaim=Claim;
