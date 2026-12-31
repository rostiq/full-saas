import { z } from 'zod';

export const healthSchema = z.object({
  status: z.enum(['ready', 'degraded']),
  api: z.literal('up'),
  database: z.enum(['up', 'down']),
});
export const errorSchema = z.object({ error: z.object({ code: z.string(), message: z.string() }) });
export type Health = z.infer<typeof healthSchema>;

export { credentialSchema,signupSchema,authIdentitySchema,authIdentityResponseSchema,authSignupResponseSchema,authLogoutResponseSchema,recoveryRequestSchema,recoveryCompletionSchema,recoveryCompletedSchema,authAdminResponseSchema } from './auth';
export type { Credential,AuthIdentity } from './auth';
