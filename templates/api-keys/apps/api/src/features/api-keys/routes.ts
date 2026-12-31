import { apiKeyCreateSchema,apiKeyRevokeSchema } from '@full-saas/contracts';
import { localAuthConfig,type AuthBindings } from '../auth/config';
import { authFailure,readAuthJson,trustedMutation,trustedRead } from '../auth/http';
import { createLocalAuthProvider } from '../auth/provider';
import { verifiedSession,type VerifiedSession } from '../auth/authorization';
import { parseBearer } from './crypto';
import { listApiKeys,issueApiKey,revokeApiKey,apiKeyProfile } from './store';

async function manage(request:Request,db:D1Database,session:VerifiedSession,path:string){
  if(path==='/api/app/api-keys')return listApiKeys(db,session);
  const body=await readAuthJson(request);
  if(!body.ok)return authFailure(body.status);
  if(path==='/api/app/api-keys/create'){
    const input=apiKeyCreateSchema.safeParse(body.body);
    return input.success?issueApiKey(db,session,input.data.label):authFailure(400);
  }
  const input=apiKeyRevokeSchema.safeParse(body.body);
  return input.success?revokeApiKey(db,session,input.data.id):authFailure(400);
}
export async function apiKeysRoute(request:Request,env:AuthBindings|undefined){
  const path=new URL(request.url).pathname,get=path==='/api/app/api-keys';
  if(request.method!==(get?'GET':'POST'))return authFailure(405);
  if(get?!trustedRead(request):!trustedMutation(request))return authFailure(403);
  const config=localAuthConfig(env,request);
  if(!config)return authFailure(503);
  try{
    const session=await verifiedSession(createLocalAuthProvider(config),request);
    return session?await manage(request,config.db,session,path):authFailure(401);
  }catch{return authFailure(503)}
}
export async function tokenProfileRoute(request:Request,env:AuthBindings|undefined){
  if(request.method!=='GET')return authFailure(405);
  if(new URL(request.url).search)return authFailure(400);
  if(!trustedRead(request))return authFailure(403);
  const config=localAuthConfig(env,request);
  if(!config)return authFailure(503);
  const token=parseBearer(request.headers.get('Authorization'));
  if(!token)return authFailure(401);
  try{return await apiKeyProfile(config.db,token)}catch{return authFailure(503)}
}
