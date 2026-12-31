import {
  teamDirectorySchema,teamInviteSchema,teamInviteIssueSchema,teamJoinedSchema,teamMemberSchema,
  teamTokenSchema,teamInviteLifetimeMs,teamInviteMaxPending,teamInviteMaxRetained,
  tenantMaxMemberships,tenantMaxMembers,tenantMaxRetainedMembers,teamMemberRemoveSchema,
} from '@full-saas/contracts';
import type { z } from 'zod';
import type { VerifiedSession } from '../auth/authorization';
import { authReply,authFailure } from '../auth/http';
import { generateOpaqueSecret,digestOpaqueSecret } from '../auth/opaque-secret';
import { tenantViewer,tenantViewerArgs,tenantScope } from '../tenants/scope';

const ownerScope=`WITH viewer AS (${tenantViewer}), scope AS (${tenantScope} AND m.role='owner')`;
const scopeArgs=(actor:VerifiedSession,tenantId:string)=>[...tenantViewerArgs(actor),tenantId] as const;
const inviteColumns=`i.invite_id AS id,i.target_email AS email,i.created_at AS createdAt,i.expires_at AS expiresAt,
  CASE WHEN i.state='pending' AND i.expires_at<=? THEN 'expired' ELSE i.state END AS status`;
const memberColumns='m.user_id AS userId,u.name,u.email,m.role,m.state,m.revision';
async function ownerAllowed(db:D1Database,actor:VerifiedSession,tenantId:string){
  return !!await db.prepare(`${ownerScope} SELECT 1 FROM scope`).bind(...scopeArgs(actor,tenantId)).first();
}
async function conflictOrDenied(db:D1Database,actor:VerifiedSession,tenantId:string){
  return await ownerAllowed(db,actor,tenantId)?authReply(409,{error:{code:'TEAM_CONFLICT',message:'Team operation unavailable'}}):authFailure(404);
}
export async function readTeam(db:D1Database,actor:VerifiedSession,tenantId:string){
  const members=await db.prepare(`${ownerScope} SELECT ${memberColumns}
    FROM scope s JOIN app_tenant_member m ON m.tenant_id=s.tenantId JOIN "user" u ON u.id=m.user_id
    ORDER BY m.role DESC,m.joined_at,m.user_id LIMIT ?`).bind(...scopeArgs(actor,tenantId),tenantMaxRetainedMembers).all();
  if(!members.results.length)return authFailure(404);
  const invites=await db.prepare(`${ownerScope} SELECT ${inviteColumns}
    FROM scope s LEFT JOIN app_team_invite i ON i.tenant_id=s.tenantId ORDER BY i.created_at DESC,i.invite_id LIMIT ?`)
    .bind(...scopeArgs(actor,tenantId),Date.now(),teamInviteMaxRetained).all<{id:string|null}>();
  if(!invites.results.length)return authFailure(404);
  return authReply(200,teamDirectorySchema.parse({members:members.results,invites:invites.results.filter(row=>row.id!==null)}));
}
export async function issueInvite(db:D1Database,actor:VerifiedSession,tenantId:string,email:string){
  const createdAt=Date.now(),expiresAt=createdAt+teamInviteLifetimeMs,id=crypto.randomUUID();
  const {token,digest}=await generateOpaqueSecret('fst_');
  const row=await db.prepare(`${ownerScope} INSERT INTO app_team_invite
      (invite_id,tenant_id,issuer_user_id,issuer_revision,target_email,target_user_id,expected_revision,token_digest,created_at,expires_at)
    SELECT ?,s.tenantId,s.viewerId,owner.credential_revision,?,target.id,m.revision,?,?,? FROM scope s
      JOIN "user" owner ON owner.id=s.viewerId LEFT JOIN "user" target ON target.email=?
      LEFT JOIN app_tenant_member m ON m.tenant_id=s.tenantId AND m.user_id=target.id
    WHERE owner.email<>? AND (m.user_id IS NULL OR (m.role='member' AND m.state='revoked'))
      AND (SELECT count(*) FROM app_team_invite WHERE tenant_id=s.tenantId)<?
      AND (SELECT count(*) FROM app_team_invite WHERE tenant_id=s.tenantId AND state='pending' AND expires_at>?)<?
      AND NOT EXISTS(SELECT 1 FROM app_team_invite WHERE tenant_id=s.tenantId AND target_email=? AND state='pending' AND expires_at>?)
    RETURNING invite_id AS id`)
    .bind(...scopeArgs(actor,tenantId),id,email,digest,createdAt,expiresAt,email,email,teamInviteMaxRetained,createdAt,teamInviteMaxPending,email,createdAt).first<{id:string}>();
  if(row?.id!==id)return conflictOrDenied(db,actor,tenantId);
  return authReply(201,teamInviteIssueSchema.parse({invite:{id,email,createdAt,expiresAt,status:'pending'},token:teamTokenSchema.parse(token)}));
}
export async function acceptInvite(db:D1Database,actor:VerifiedSession,token:string){
  const now=Date.now(),digest=await digestOpaqueSecret(token);
  const row=await db.prepare(`WITH viewer AS (${tenantViewer}) UPDATE app_team_invite
    SET state='accepted',accepted_user_id=(SELECT id FROM viewer),accepted_at=?
    WHERE token_digest=? AND state='pending' AND expires_at>? AND target_email=?
      AND EXISTS(SELECT 1 FROM viewer v WHERE target_user_id IS NULL OR target_user_id=v.id)
      AND EXISTS(SELECT 1 FROM app_tenant_member owner JOIN "user" u ON u.id=owner.user_id JOIN app_account_access a ON a.user_id=u.id
        WHERE owner.tenant_id=app_team_invite.tenant_id AND owner.user_id=issuer_user_id AND owner.role='owner' AND owner.state='active'
          AND u.emailVerified=1 AND a.state='active' AND u.credential_revision=issuer_revision)
      AND ((expected_revision IS NULL AND NOT EXISTS(SELECT 1 FROM app_tenant_member m WHERE m.tenant_id=app_team_invite.tenant_id AND m.user_id=(SELECT id FROM viewer))
          AND (SELECT count(*) FROM app_tenant_member m WHERE m.tenant_id=app_team_invite.tenant_id)<?)
        OR (expected_revision IS NOT NULL AND EXISTS(SELECT 1 FROM app_tenant_member m WHERE m.tenant_id=app_team_invite.tenant_id AND m.user_id=(SELECT id FROM viewer)
          AND m.role='member' AND m.state='revoked' AND m.revision=expected_revision)))
      AND (SELECT count(*) FROM app_tenant_member m WHERE m.user_id=(SELECT id FROM viewer) AND m.state='active')<?
      AND (SELECT count(*) FROM app_tenant_member m WHERE m.tenant_id=app_team_invite.tenant_id AND m.state='active')<?
    RETURNING tenant_id AS tenantId`).bind(...tenantViewerArgs(actor),now,digest,now,actor.user.email,tenantMaxRetainedMembers,tenantMaxMemberships,tenantMaxMembers).first();
  return row?authReply(200,teamJoinedSchema.parse(row)):authFailure(404);
}
export async function revokeInvite(db:D1Database,actor:VerifiedSession,tenantId:string,inviteId:string){
  const row=await db.prepare(`${ownerScope} UPDATE app_team_invite SET state='revoked',revoked_at=?
    WHERE invite_id=? AND tenant_id=(SELECT tenantId FROM scope) AND state='pending'
    RETURNING invite_id AS id,target_email AS email,created_at AS createdAt,expires_at AS expiresAt,state AS status`)
    .bind(...scopeArgs(actor,tenantId),Date.now(),inviteId).first();
  return row?authReply(200,teamInviteSchema.parse(row)):conflictOrDenied(db,actor,tenantId);
}
export async function removeMember(db:D1Database,actor:VerifiedSession,input:z.infer<typeof teamMemberRemoveSchema>){
  await db.prepare(`${ownerScope} INSERT INTO app_team_revocation(operation_id,tenant_id,target_user_id,actor_user_id,expected_revision,revoked_at)
    SELECT ?,s.tenantId,?,s.viewerId,?,? FROM scope s WHERE EXISTS(SELECT 1 FROM app_tenant_member m
      WHERE m.tenant_id=s.tenantId AND m.user_id=? AND m.role='member' AND m.state='active' AND m.revision=?)
      AND NOT EXISTS(SELECT 1 FROM app_team_revocation WHERE operation_id=?)`)
    .bind(...scopeArgs(actor,input.tenantId),input.operationId,input.userId,input.expectedRevision,Date.now(),input.userId,input.expectedRevision,input.operationId).run();
  const row=await db.prepare(`${ownerScope} SELECT ${memberColumns} FROM scope s
    JOIN app_team_revocation r ON r.tenant_id=s.tenantId AND r.actor_user_id=s.viewerId
    JOIN app_tenant_member m ON m.tenant_id=s.tenantId AND m.user_id=r.target_user_id
    JOIN "user" u ON u.id=m.user_id
    WHERE r.operation_id=? AND r.target_user_id=? AND r.expected_revision=? AND m.state='revoked' AND m.revision=r.expected_revision+1`)
    .bind(...scopeArgs(actor,input.tenantId),input.operationId,input.userId,input.expectedRevision).first();
  return row?authReply(200,teamMemberSchema.parse(row)):conflictOrDenied(db,actor,input.tenantId);
}
