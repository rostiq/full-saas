import { authIdentityResponseSchema,authSignupResponseSchema,authLogoutResponseSchema,recoveryCompletedSchema,
  credentialSchema,signupSchema,recoveryRequestSchema,recoveryCompletionSchema,workspaceSummarySchema,profileSchema,profileUpdateSchema,type ProfileUpdate,adminUserPageSchema,adminAuditPageSchema,adminUserSchema,adminAccessUpdateSchema,type AdminAccessUpdate,adminDirectoryQuerySchema,type AdminDirectoryQuery } from '@full-saas/contracts';
import type { z } from 'zod';
import type { AuthMode } from './location';

export type Failure='invalid'|'credentials'|'rate'|'unavailable'|'conflict'|'forbidden';
export type AuthResult<T>={ok:true;data:T}|{ok:false;reason:Failure};
function failure(status:number):Failure{
  if(status===400||status===413)return 'invalid';
  if(status===401)return 'credentials';
  if(status===403)return 'forbidden';
  if(status===429)return 'rate';
  if(status===409)return 'conflict';
  return 'unavailable';
}
async function request<T>(route:string,schema:z.ZodType<T>,body?:unknown):Promise<AuthResult<T>>{
  try{
    const response=await fetch(route,{credentials:'same-origin',redirect:'error',cache:'no-store',
      signal:AbortSignal.timeout(15000),...(body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
    if(!response.ok)return {ok:false,reason:failure(response.status)};
    const parsed=schema.safeParse(await response.json());
    return parsed.success?{ok:true,data:parsed.data}:{ok:false,reason:'unavailable'};
  }catch{return {ok:false,reason:'unavailable'}}
}
export const readIdentity=()=>request('/api/auth/session',authIdentityResponseSchema);
export const readWorkspace=()=>request('/api/app/summary',workspaceSummarySchema);
export const readProfile=()=>request('/api/app/profile',profileSchema);
export const saveProfile=(input:ProfileUpdate)=>request('/api/app/profile',profileSchema,profileUpdateSchema.parse(input));
export const queryAdminUsers=(input:AdminDirectoryQuery)=>request('/api/app/admin/users/query',adminUserPageSchema,adminDirectoryQuerySchema.parse(input));
export const readAdminAudit=(cursor:string|null)=>request('/api/app/admin/audit'+(cursor===null?'':'?'+new URLSearchParams({cursor})),adminAuditPageSchema);
export const saveAdminAccess=(input:AdminAccessUpdate)=>request('/api/app/admin/access',adminUserSchema,adminAccessUpdateSchema.parse(input));
export const signOut=()=>request('/api/auth/sign-out',authLogoutResponseSchema,{});
const invalid={ok:false,reason:'invalid'} as const;

export async function submitAuth(mode:AuthMode,form:FormData,token:string|null):Promise<AuthResult<unknown>>{
  const email=form.get('email'),password=form.get('password'),name=form.get('name');
  switch(mode){
    case 'login':{
      const parsed=credentialSchema.safeParse({email,password});
      return parsed.success?request('/api/auth/sign-in/email',authIdentityResponseSchema,parsed.data):invalid;
    }
    case 'register':{
      const parsed=signupSchema.safeParse({email,password,name});
      return parsed.success?request('/api/auth/sign-up/email',authSignupResponseSchema,parsed.data):invalid;
    }
    case 'forgot':{
      const parsed=recoveryRequestSchema.safeParse({email});
      return parsed.success?request('/api/auth/request-password-reset',authSignupResponseSchema,parsed.data):invalid;
    }
    case 'reset':{
      const parsed=recoveryCompletionSchema.safeParse({token,newPassword:password});
      return parsed.success?request('/api/auth/reset-password',recoveryCompletedSchema,parsed.data):invalid;
    }
  }
}
