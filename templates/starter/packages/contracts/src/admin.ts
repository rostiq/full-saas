import { z } from 'zod';
export const accountRoles=['member','admin'] as const;
export const accountStates=['active','suspended'] as const;
const accountId=z.string().min(1).max(128);
const revision=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const role=z.enum(accountRoles),state=z.enum(accountStates);
export const adminUserSchema=z.object({id:accountId,name:z.string().min(1).max(80),email:z.email().max(320),
  emailVerified:z.boolean(),role,state,revision}).strict();
export const directoryPageSize=25;
export const adminUserPageSchema=z.object({users:z.array(adminUserSchema).max(directoryPageSize),nextCursor:accountId.nullable()}).strict();
export const adminAccessUpdateSchema=z.object({userId:accountId,role,state,
  expectedRevision:revision.max(Number.MAX_SAFE_INTEGER-1),operationId:z.uuid()}).strict();
export type AdminUser=z.infer<typeof adminUserSchema>;
export type AdminUserPage=z.infer<typeof adminUserPageSchema>;
export type AdminAccessUpdate=z.infer<typeof adminAccessUpdateSchema>;
export const auditCursorSchema=z.string().min(1).max(160);
export const auditPageSize=directoryPageSize;
export const adminAuditEntrySchema=z.object({
  id:auditCursorSchema,actorId:accountId,targetId:accountId,previousRole:role,nextRole:role,
  previousState:state,nextState:state,previousRevision:revision,nextRevision:revision,
  occurredAt:z.number().int().positive().max(8640000000000000),
}).strict();
export const adminAuditPageSchema=z.object({items:z.array(adminAuditEntrySchema).max(auditPageSize),nextCursor:auditCursorSchema.nullable()}).strict();
export type AdminAuditEntry=z.infer<typeof adminAuditEntrySchema>;
export type AdminAuditPage=z.infer<typeof adminAuditPageSchema>;
export const directorySorts=['id','name','email'] as const;
export const sortDirections=['asc','desc'] as const;
export const adminDirectoryQuerySchema=z.object({
  search:z.string().trim().max(80),role:role.nullable(),state:state.nullable(),
  sort:z.enum(directorySorts),direction:z.enum(sortDirections),cursor:accountId.nullable(),
}).strict();
export type AdminDirectoryQuery=z.infer<typeof adminDirectoryQuerySchema>;
export const defaultDirectoryQuery:AdminDirectoryQuery={search:'',role:null,state:null,sort:'name',direction:'asc',cursor:null};
