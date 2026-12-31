export const localAuthOrigin='http://127.0.0.1:5173';
const directLocalApiOrigin='http://127.0.0.1:8787';
export const mailLifetimeSeconds=900;
export const authBodyLimit=16*1024;
const secretPattern=/^[A-Za-z0-9_-]{43}$/;

export type AuthBindings={DB?:D1Database;FULL_SAAS_AUTH_MODE?:string;BETTER_AUTH_SECRET?:string};
export function localAuthConfig(env:AuthBindings|undefined,request:Request){
  const origin=new URL(request.url).origin;
  if(env?.FULL_SAAS_AUTH_MODE!=='local'||!env.DB||!env.BETTER_AUTH_SECRET||!secretPattern.test(env.BETTER_AUTH_SECRET))return null;
  if(origin!==localAuthOrigin&&origin!==directLocalApiOrigin)return null;
  return {db:env.DB,secret:env.BETTER_AUTH_SECRET};
}
