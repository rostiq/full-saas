import { z } from 'zod';
import { authIdentityResponseSchema } from '@full-saas/contracts';
import { request } from './api';

const statusSchema=z.object({available:z.boolean(),enabled:z.boolean()}).strict();
const enrollmentSchema=z.object({totpURI:z.string().startsWith('otpauth://totp/'),backupCodes:z.array(z.string()).min(1).max(20)}).strict();
const enabledSchema=z.object({enabled:z.boolean()}).strict();
export type FactorStatus=z.infer<typeof statusSchema>;
export type Enrollment=z.infer<typeof enrollmentSchema>;
export const readFactorStatus=()=>request('/api/auth/2fa/status',statusSchema);
export const setupFactor=(password:string)=>request('/api/auth/2fa/setup',enrollmentSchema,{password});
export const confirmFactor=(code:string)=>request('/api/auth/2fa/confirm',enabledSchema,{code});
export const disableFactor=(password:string,code:string)=>request('/api/auth/2fa/disable',enabledSchema,{password,code});
export const verifyFactor=(method:'totp'|'backup',code:string)=>request('/api/auth/2fa/verify',authIdentityResponseSchema,{method,code});
