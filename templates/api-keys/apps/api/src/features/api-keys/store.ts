import { apiKeyMaxActive,apiKeyMaxRetained,apiKeyLifetimeMs,apiKeyScope,apiKeyLabelSchema,apiKeyTokenSchema,apiKeyIssueSchema,apiKeyMetadataSchema,apiKeyListSchema,apiKeyProfileSchema } from '@full-saas/contracts';
import { verifiedSessionPredicate,activeAccessPredicate,type VerifiedSession } from '../auth/authorization';
import { authReply,authFailure } from '../auth/http';
import { generateApiKey,digestKey } from './crypto';

const viewer=`SELECT u.id AS user_id,u.credential_revision FROM session s JOIN "user" u ON u.id=s.userId WHERE ${verifiedSessionPredicate}`;
const identity=(session:VerifiedSession)=>[session.sessionId,session.user.id,session.user.email] as const;
const metadata=`k.key_id AS id,k.label,k.scope,k.created_at AS createdAt,k.expires_at AS expiresAt,k.revoked_at AS revokedAt,
 CASE WHEN k.revoked_at IS NOT NULL THEN 'revoked'
      WHEN k.expires_at<=? THEN 'expired'
      WHEN k.credential_revision<>v.credential_revision THEN 'invalidated' ELSE 'active' END AS status`;
type Row={id:string|null;label:string|null;scope:string|null;createdAt:number|null;expiresAt:number|null;revokedAt:number|null;status:string};

export async function listApiKeys(db:D1Database,session:VerifiedSession){
  const {results}=await db.prepare(`WITH viewer AS (${viewer}) SELECT ${metadata}
    FROM viewer v LEFT JOIN app_api_key k ON k.owner_user_id=v.user_id ORDER BY k.created_at DESC,k.key_id DESC LIMIT ?`)
    .bind(...identity(session),Date.now(),apiKeyMaxRetained).all<Row>();
  if(!results.length)return authFailure(401);
  return authReply(200,apiKeyListSchema.parse({keys:results.filter(row=>row.id!==null)}));
}
export async function issueApiKey(db:D1Database,session:VerifiedSession,label:string){
  if(!apiKeyLabelSchema.safeParse(label).success)return authFailure(400);
  const {token,digest}=await generateApiKey(),id=crypto.randomUUID(),createdAt=Date.now(),expiresAt=createdAt+apiKeyLifetimeMs;
  const result=await db.prepare(`WITH viewer AS (${viewer}) INSERT INTO app_api_key
      (key_id,owner_user_id,key_digest,label,scope,credential_revision,created_at,expires_at)
    SELECT ?,v.user_id,?,?,?,v.credential_revision,?,? FROM viewer v
    WHERE (SELECT count(*) FROM app_api_key WHERE owner_user_id=v.user_id)<?
      AND (SELECT count(*) FROM app_api_key WHERE owner_user_id=v.user_id AND revoked_at IS NULL AND credential_revision=v.credential_revision AND expires_at>?)<?`)
    .bind(...identity(session),id,digest,label,apiKeyScope,createdAt,expiresAt,apiKeyMaxRetained,createdAt,apiKeyMaxActive).run();
  if(result.meta.changes!==1){
    const current=await db.prepare(viewer).bind(...identity(session)).first();
    return current?authReply(409,{error:{code:'API_KEY_LIMIT',message:'API key limit reached'}}):authFailure(401);
  }
  // One-time bearer response after the exact authorized insertion; never stored.
  return authReply(201,apiKeyIssueSchema.parse({key:{id,label,scope:apiKeyScope,createdAt,expiresAt,revokedAt:null,status:'active'},token}));
}
export async function revokeApiKey(db:D1Database,session:VerifiedSession,id:string){
  await db.prepare(`WITH viewer AS (${viewer}) UPDATE app_api_key SET revoked_at=MAX(created_at,?)
    WHERE key_id=? AND owner_user_id=(SELECT user_id FROM viewer) AND revoked_at IS NULL`)
    .bind(...identity(session),Date.now(),id).run();
  const result=await db.prepare(`WITH viewer AS (${viewer}) SELECT ${metadata}
    FROM viewer v LEFT JOIN app_api_key k ON k.owner_user_id=v.user_id AND k.key_id=?`)
    .bind(...identity(session),Date.now(),id).first<Row>();
  if(!result)return authFailure(401);
  return result.id===null?authFailure(404):result.revokedAt===null?authFailure(503):authReply(200,apiKeyMetadataSchema.parse(result));
}
export async function apiKeyProfile(db:D1Database,token:string){
  if(!apiKeyTokenSchema.safeParse(token).success)return authFailure(401);
  const digest=await digestKey(token);
  // Dedicated read-only API. No cookie fallback, no client-supplied owner or role.
  const row=await db.prepare(`SELECT u.id AS userId,u.name,k.scope FROM app_api_key k
    JOIN "user" u ON u.id=k.owner_user_id WHERE k.key_digest=? AND k.scope=? AND k.revoked_at IS NULL
    AND k.expires_at>? AND k.credential_revision=u.credential_revision AND u.emailVerified=1 AND ${activeAccessPredicate}`)
    .bind(digest,apiKeyScope,Date.now()).first();
  return row?authReply(200,apiKeyProfileSchema.parse(row)):authFailure(401);
}
