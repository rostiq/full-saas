import { limits,validEmail,validMailId } from './email-config.mjs';
const quote=value=>"'"+value.replaceAll("'","''")+"'";
function timestamp(value){if(!Number.isSafeInteger(value)||value<=0)throw Error('Invalid mail clock');return value}
function mailId(value){if(!validMailId(value))throw Error('Invalid mail identifier');return quote(value)}
function email(value){if(!validEmail(value))throw Error('Invalid configured inbox');return quote(value)}
function digest(value){if(typeof value!=='string'||! /^[0-9a-f]{64}$/u.test(value))throw Error('Invalid payload digest');return quote(value)}
function eligible(recipient,now){
  const time=timestamp(now);
  return `m.recipient=${email(recipient)} AND m.expires_at>${time}
    AND NOT EXISTS(SELECT 1 FROM auth_local_mail newer WHERE newer.recipient=m.recipient AND newer.purpose=m.purpose
      AND (newer.created_at>m.created_at OR (newer.created_at=m.created_at AND newer.id>m.id)))
    AND EXISTS(SELECT 1 FROM "user" u JOIN account a ON a.userId=u.id AND a.accountId=u.id AND a.providerId='credential' AND a.password IS NOT NULL
      WHERE u.email=m.recipient AND ((m.purpose='verify_email' AND u.emailVerified=0)
        OR (m.purpose='reset_password' AND u.emailVerified=1 AND EXISTS(
          SELECT 1 FROM auth_recovery_grant g WHERE g.user_id=u.id AND g.operation_id=m.id
            AND g.state='pending' AND g.expires_at>${time} AND g.credential_revision=u.credential_revision))))`;
}
export function listMailQuery(recipient,now){
  return `SELECT m.id,m.purpose,m.expires_at,d.state,d.attempts FROM auth_local_mail m
    LEFT JOIN app_email_delivery d ON d.mail_id=m.id WHERE ${eligible(recipient,now)}
    ORDER BY m.created_at DESC,m.id DESC LIMIT 10`;
}
export function readMailQuery(id,recipient,now){
  return `SELECT m.id,m.recipient,m.purpose,m.url,m.expires_at,d.state,d.attempts
    FROM auth_local_mail m LEFT JOIN app_email_delivery d ON d.mail_id=m.id
    WHERE m.id=${mailId(id)} AND ${eligible(recipient,now)}`;
}
export function readReceiptQuery(id,recipient){
  return `SELECT d.mail_id AS id,d.state,d.attempts,d.created_at,d.updated_at,d.lease_until
    FROM app_email_delivery d JOIN auth_local_mail m ON m.id=d.mail_id
    WHERE d.mail_id=${mailId(id)} AND m.recipient=${email(recipient)}`;
}
function quota(now){
  return `(SELECT coalesce(sum(attempts),0) FROM app_email_delivery WHERE updated_at>=${Math.max(0,now-limits.hourMs)})<${limits.hourly}
    AND (SELECT coalesce(sum(attempts),0) FROM app_email_delivery WHERE updated_at>=${Math.max(0,now-limits.dayMs)})<${limits.daily}`;
}
export function claimMailQuery({id,recipient,payloadDigest,operationId,now}){
  const time=timestamp(now),lease=time+limits.leaseMs;
  return `INSERT INTO app_email_delivery(mail_id,payload_digest,operation_id,state,attempts,created_at,updated_at,lease_until)
    SELECT m.id,${digest(payloadDigest)},${mailId(operationId)},'claimed',1,${time},${time},${lease}
    FROM auth_local_mail m WHERE m.id=${mailId(id)} AND ${eligible(recipient,time)} AND ${quota(time)}
      AND ((SELECT count(*) FROM app_email_delivery)<${limits.retained} OR EXISTS(SELECT 1 FROM app_email_delivery WHERE mail_id=m.id))
    ON CONFLICT(mail_id) DO UPDATE SET operation_id=excluded.operation_id,state='claimed',attempts=app_email_delivery.attempts+1,
      updated_at=excluded.updated_at,lease_until=excluded.lease_until
    WHERE app_email_delivery.payload_digest=excluded.payload_digest AND app_email_delivery.state IN('claimed','retryable')
      AND app_email_delivery.attempts<${limits.attempts} AND app_email_delivery.lease_until<=${time}
    RETURNING mail_id,operation_id,attempts`;
}
export function completeMailQuery({id,operationId,state,providerId,now}){
  const time=timestamp(now);
  if(!['accepted','retryable','rejected'].includes(state))throw Error('Invalid delivery result');
  if(state==='accepted'?(typeof providerId!=='string'||! /^[A-Za-z0-9_-]{1,128}$/u.test(providerId)):providerId!==null)throw Error('Invalid delivery receipt');
  const lease=state==='retryable'?time+limits.leaseMs:time;
  return `UPDATE app_email_delivery SET state=${quote(state)},provider_id=${providerId===null?'NULL':quote(providerId)},
    updated_at=${time},lease_until=${lease} WHERE mail_id=${mailId(id)} AND operation_id=${mailId(operationId)} AND state='claimed'
    RETURNING state,attempts`;
}
