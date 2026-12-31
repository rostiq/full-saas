import { z } from 'zod';
export const apiKeyMaxActive=5;
export const apiKeyMaxRetained=20;
export const apiKeyLifetimeMs=30*24*60*60*1000;
export const apiKeyScope='profile:read' as const;
export const apiKeyLabelSchema=z.string().min(1).max(40).refine(value=>value===value.trim()&&value===value.normalize('NFC')&&!/[\p{Cc}\p{Cf}\uD800-\uDFFF]/u.test(value));
export const apiKeyIdSchema=z.uuid();
const timestamp=z.number().int().positive().max(8_640_000_000_000_000);
export const apiKeyTokenSchema=z.string().regex(/^fsak_[A-Za-z0-9_-]{43}$/u);
export const apiKeyCreateSchema=z.object({label:apiKeyLabelSchema}).strict();
export const apiKeyRevokeSchema=z.object({id:apiKeyIdSchema}).strict();
export const apiKeyMetadataSchema=z.object({id:apiKeyIdSchema,label:apiKeyLabelSchema,scope:z.literal(apiKeyScope),createdAt:timestamp,expiresAt:timestamp,
  revokedAt:timestamp.nullable(),status:z.enum(['active','revoked','expired','invalidated'])}).strict();
export const apiKeyIssueSchema=z.object({key:apiKeyMetadataSchema,token:apiKeyTokenSchema}).strict();
export const apiKeyListSchema=z.object({keys:z.array(apiKeyMetadataSchema).max(apiKeyMaxRetained)}).strict();
export const apiKeyProfileSchema=z.object({userId:z.string().min(1).max(128),name:z.string().min(1).max(80),scope:z.literal(apiKeyScope)}).strict();
export type ApiKeyMetadata=z.infer<typeof apiKeyMetadataSchema>;
export type ApiKeyIssue=z.infer<typeof apiKeyIssueSchema>;
