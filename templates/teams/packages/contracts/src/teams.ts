import { z } from 'zod';
import { tenantIdSchema,tenantRoleSchema,tenantMaxRetainedMembers } from './tenants';
export const teamInviteMaxRetained=50;
export const teamInviteMaxPending=10;
export const teamInviteLifetimeMs=86_400_000;
const timestamp=z.number().int().positive().max(8_640_000_000_000_000);
const userId=z.string().min(1).max(128);
const revision=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const teamEmailSchema=z.email().max(320).refine(value=>value===value.trim()&&value===value.toLowerCase());
export const teamTokenSchema=z.string().regex(/^fst_[A-Za-z0-9_-]{43}$/u);
export const teamInviteSchema=z.object({id:tenantIdSchema,email:teamEmailSchema,createdAt:timestamp,expiresAt:timestamp,
  status:z.enum(['pending','accepted','revoked','expired'])}).strict();
export const teamInviteCreateSchema=z.object({tenantId:tenantIdSchema,email:teamEmailSchema}).strict();
export const teamInviteIssueSchema=z.object({invite:teamInviteSchema,token:teamTokenSchema}).strict();
export const teamInviteAcceptSchema=z.object({token:teamTokenSchema}).strict();
export const teamJoinedSchema=z.object({tenantId:tenantIdSchema}).strict();
export const teamInviteRevokeSchema=z.object({tenantId:tenantIdSchema,inviteId:tenantIdSchema}).strict();
export const teamMemberSchema=z.object({userId,name:z.string().max(80),email:teamEmailSchema,role:tenantRoleSchema,
  state:z.enum(['active','revoked']),revision}).strict();
export const teamMemberRemoveSchema=z.object({tenantId:tenantIdSchema,userId,expectedRevision:revision,operationId:tenantIdSchema}).strict();
export const teamDirectorySchema=z.object({members:z.array(teamMemberSchema).max(tenantMaxRetainedMembers),invites:z.array(teamInviteSchema).max(teamInviteMaxRetained)}).strict();
export type TeamMember=z.infer<typeof teamMemberSchema>;
export type TeamInvite=z.infer<typeof teamInviteSchema>;
export type TeamDirectory=z.infer<typeof teamDirectorySchema>;
