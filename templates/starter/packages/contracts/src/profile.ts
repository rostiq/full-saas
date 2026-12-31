import { z } from 'zod';
import { authIdentitySchema } from './auth';
export const locales=['en','uk'] as const;
export const themes=['light','dark','system'] as const;
export const userPreferencesSchema=z.object({locale:z.enum(locales),theme:z.enum(themes)}).strict();
export type Preferences=z.infer<typeof userPreferencesSchema>;
export type Locale=Preferences['locale'];
export type Theme=Preferences['theme'];
export const profileSchema=z.object({user:authIdentitySchema,preferences:userPreferencesSchema.nullable(),
  revision:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)}).strict();
export const profileUpdateSchema=userPreferencesSchema.extend({name:z.string().trim().min(1).max(80),
  expectedRevision:z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER-1)}).strict();
export type Profile=z.infer<typeof profileSchema>;
export type ProfileUpdate=z.infer<typeof profileUpdateSchema>;
