import { z } from 'zod';
import { authIdentitySchema } from './auth';
import { userPreferencesSchema } from './profile';

export const healthSchema = z.object({
  status: z.enum(['ready', 'degraded']),
  api: z.literal('up'),
  database: z.enum(['up', 'down']),
});
export const errorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
export type Health = z.infer<typeof healthSchema>;
export const workspaceSummarySchema=z.object({user:authIdentitySchema,health:healthSchema,preferences:userPreferencesSchema.nullable(),canAdmin:z.boolean()}).strict();
export type WorkspaceSummary=z.infer<typeof workspaceSummarySchema>;

export { credentialSchema,signupSchema,authIdentitySchema,authIdentityResponseSchema,authSignupResponseSchema,authLogoutResponseSchema,recoveryRequestSchema,recoveryCompletionSchema,recoveryCompletedSchema,authAdminResponseSchema } from './auth';
export type { Credential,AuthIdentity } from './auth';

export { locales,themes,userPreferencesSchema,profileSchema,profileUpdateSchema } from './profile';
export type { Locale,Theme,Preferences,Profile,ProfileUpdate } from './profile';
export { accountRoles,accountStates,adminUserSchema,adminUserPageSchema,adminAccessUpdateSchema } from './admin';
export type { AdminUser,AdminUserPage,AdminAccessUpdate } from './admin';
export { directoryPageSize,directorySorts,sortDirections,adminDirectoryQuerySchema,defaultDirectoryQuery } from './admin';
export type { AdminDirectoryQuery } from './admin';
export { adminAuditPageSchema,auditCursorSchema,auditPageSize } from './admin';
export type { AdminAuditEntry,AdminAuditPage } from './admin';
