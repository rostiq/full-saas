import { profileSchema,userPreferencesSchema } from '@full-saas/contracts';

export type PreferenceRow={preferred_locale:string|null;preferred_theme:string|null};
export type ProfileRow=PreferenceRow&{id:string;name:string;email:string;emailVerified:number;profile_revision:number};
export function storedPreferences(row:PreferenceRow){
  if(row.preferred_locale===null&&row.preferred_theme===null)return null;
  return userPreferencesSchema.parse({locale:row.preferred_locale,theme:row.preferred_theme});
}
export function storedProfile(row:ProfileRow){
  return profileSchema.parse({user:{id:row.id,name:row.name,email:row.email,emailVerified:row.emailVerified===1},
    preferences:storedPreferences(row),revision:row.profile_revision});
}
