import { z } from 'zod';
export const accountRoles=['member','admin'] as const;
export const accountStates=['active','suspended'] as const;
const accountId=z.string().min(1).max(128);
const revision=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const role=z.enum(accountRoles),state=z.enum(accountStates);
export const adminUserSchema=z.object({id:accountId,name:z.string().min(1).max(80),email:z.email().max(320),
  emailVerified:z.boolean(),role,state,revision}).strict();
export const adminUserPageSchema=z.object({users:z.array(adminUserSchema).max(25),nextCursor:accountId.nullable()}).strict();
export const adminAccessUpdateSchema=z.object({userId:accountId,role,state,
  expectedRevision:revision.max(Number.MAX_SAFE_INTEGER-1),operationId:z.uuid()}).strict();
export type AdminUser=z.infer<typeof adminUserSchema>;
export type AdminUserPage=z.infer<typeof adminUserPageSchema>;
export type AdminAccessUpdate=z.infer<typeof adminAccessUpdateSchema>;
