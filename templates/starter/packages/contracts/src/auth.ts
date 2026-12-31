import { z } from 'zod';

export const credentialSchema=z.object({
  email:z.email().max(320).transform(value=>value.toLowerCase()),
  password:z.string().min(12).max(128),
}).strict();
export const signupSchema=credentialSchema.extend({name:z.string().trim().min(1).max(80)}).strict();
export const authIdentitySchema=z.object({
  id:z.string().min(1).max(128),name:z.string().max(80),email:z.email().max(320),emailVerified:z.literal(true),
});
export const authIdentityResponseSchema=z.object({user:authIdentitySchema}).strict();
export const authSignupResponseSchema=z.object({accepted:z.literal(true)}).strict();
export const authLogoutResponseSchema=z.object({signedOut:z.literal(true)}).strict();
export type Credential=z.infer<typeof credentialSchema>;
export type AuthIdentity=z.infer<typeof authIdentitySchema>;
