import type { AuthBindings } from '../auth/config';
export const googleIssuer='https://accounts.google.com';
export const googleAuthorizationURL=googleIssuer+'/o/oauth2/v2/auth';
export const googleTokenURL='https://oauth2.googleapis.com/token';
export const googleDiscoveryURL=googleIssuer+'/.well-known/openid-configuration';
export type GoogleConfig={clientId:string;clientSecret:string};
type GoogleBindings=AuthBindings&{FULL_SAAS_GOOGLE_CLIENT_ID?:string;FULL_SAAS_GOOGLE_CLIENT_SECRET?:string;FULL_SAAS_GOOGLE_ENABLED?:string};
export function googleConfig(env:GoogleBindings|undefined):GoogleConfig|null{
  if(env?.FULL_SAAS_GOOGLE_ENABLED!=='true')return null;
  const clientId=env.FULL_SAAS_GOOGLE_CLIENT_ID,clientSecret=env.FULL_SAAS_GOOGLE_CLIENT_SECRET;
  if(!clientId||!/^\d{1,30}-[A-Za-z0-9_-]{10,100}\.apps\.googleusercontent\.com$/u.test(clientId))return null;
  if(!clientSecret||clientSecret===env.BETTER_AUTH_SECRET||!/^[A-Za-z0-9_-]{20,128}$/u.test(clientSecret))return null;
  return {clientId,clientSecret};
}
