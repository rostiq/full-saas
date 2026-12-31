import { tenantCreateSchema,tenantRecordCreateSchema,tenantIdSchema } from '@full-saas/contracts';
import { localAuthConfig,type AuthBindings } from '../auth/config';
import { authFailure,readAuthJson,trustedMutation,trustedRead } from '../auth/http';
import { createLocalAuthProvider } from '../auth/provider';
import { verifiedSession,type VerifiedSession } from '../auth/authorization';
import { createTenant,listTenants,createRecord,readRecords } from './store';

async function read(request:Request,db:D1Database,actor:VerifiedSession,path:string){
  const query=new URL(request.url).searchParams;
  if(path==='/api/app/tenants')return query.size?authFailure(400):listTenants(db,actor);
  if(query.size!==1||query.getAll('tenantId').length!==1)return authFailure(400);
  const id=tenantIdSchema.safeParse(query.get('tenantId'));
  return id.success?readRecords(db,actor,id.data):authFailure(400);
}
async function mutate(request:Request,db:D1Database,actor:VerifiedSession,path:string){
  if(new URL(request.url).search)return authFailure(400);
  const body=await readAuthJson(request);
  if(!body.ok)return authFailure(body.status);
  if(path==='/api/app/tenants/create'){
    const data=tenantCreateSchema.safeParse(body.body);
    return data.success?createTenant(db,actor,data.data.name):authFailure(400);
  }
  const data=tenantRecordCreateSchema.safeParse(body.body);
  return data.success?createRecord(db,actor,data.data.tenantId,data.data.text):authFailure(400);
}
export async function tenantsRoute(request:Request,env:AuthBindings|undefined){
  const path=new URL(request.url).pathname,readOnly=path==='/api/app/tenants'||path==='/api/app/tenant/records';
  if(request.method!==(readOnly?'GET':'POST'))return authFailure(405);
  if(readOnly?!trustedRead(request):!trustedMutation(request))return authFailure(403);
  const config=localAuthConfig(env,request);
  if(!config)return authFailure(503);
  try{
    const actor=await verifiedSession(createLocalAuthProvider(config),request);
    if(!actor)return authFailure(401);
    return await(readOnly?read(request,config.db,actor,path):mutate(request,config.db,actor,path));
  }catch{return authFailure(503)}
}
