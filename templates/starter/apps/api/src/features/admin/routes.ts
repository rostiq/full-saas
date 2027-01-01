import { adminAccessUpdateSchema,adminDirectoryQuerySchema,auditCursorSchema } from '@full-saas/contracts';
import { localAuthConfig,type AuthBindings } from '../auth/config';
import { authFailure,readAuthJson,trustedMutation,trustedRead } from '../auth/http';
import { createLocalAuthProvider } from '../auth/provider';
import { verifiedSession,type VerifiedSession } from '../auth/authorization';
import { changeAccess,readUsers,queryUsers } from './store';
import { readAuditPage } from './audit';

async function update(request:Request,db:D1Database,actor:VerifiedSession){
  const body=await readAuthJson(request);
  if(!body.ok)return authFailure(body.status);
  const parsed=adminAccessUpdateSchema.safeParse(body.body);
  return parsed.success?changeAccess(db,actor,parsed.data):authFailure(400);
}
async function directory(request:Request,db:D1Database,actor:VerifiedSession){
  const body=await readAuthJson(request);
  if(!body.ok)return authFailure(body.status);
  const parsed=adminDirectoryQuerySchema.safeParse(body.body);
  return parsed.success?queryUsers(db,actor,parsed.data):authFailure(400);
}
function read(request:Request,db:D1Database,actor:VerifiedSession){
  const params=new URL(request.url).searchParams;
  const cursor=params.getAll('cursor');
  if([...params.keys()].some(key=>key!=='cursor')||cursor.length>1||(cursor[0]?.length??0)>128)return authFailure(400);
  return readUsers(db,actor,cursor[0]??'');
}
function audit(request:Request,db:D1Database,actor:VerifiedSession){
  const params=new URL(request.url).searchParams,cursors=params.getAll('cursor');
  if([...params.keys()].some(key=>key!=='cursor')||cursors.length>1)return authFailure(400);
  if(cursors.length===0)return readAuditPage(db,actor,null);
  const parsed=auditCursorSchema.safeParse(cursors[0]);
  return parsed.success?readAuditPage(db,actor,parsed.data):authFailure(400);
}
export async function adminRoute(request:Request,env:AuthBindings|undefined){
  const path=new URL(request.url).pathname;
  const isAudit=path==='/api/app/admin/audit';
  const get=path==='/api/app/admin/users'||isAudit;
  if(request.method!==(get?'GET':'POST'))return authFailure(405);
  if(get?!trustedRead(request):!trustedMutation(request))return authFailure(403);
  const config=localAuthConfig(env,request);
  if(!config)return authFailure(503);
  try{
    const actor=await verifiedSession(createLocalAuthProvider(config),request);
    if(!actor)return authFailure(401);
    if(isAudit)return await audit(request,config.db,actor);
    if(get)return await read(request,config.db,actor);
    return await (path==='/api/app/admin/access'?update(request,config.db,actor):directory(request,config.db,actor));
  }catch{return authFailure(503)}
}
