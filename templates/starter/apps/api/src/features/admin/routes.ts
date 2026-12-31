import { adminAccessUpdateSchema } from '@full-saas/contracts';
import { localAuthConfig,type AuthBindings } from '../auth/config';
import { authFailure,readAuthJson,trustedMutation,trustedRead } from '../auth/http';
import { createLocalAuthProvider } from '../auth/provider';
import { verifiedSession,type VerifiedSession } from '../auth/authorization';
import { changeAccess,readUsers } from './store';

async function update(request:Request,db:D1Database,actor:VerifiedSession){
  const body=await readAuthJson(request);
  if(!body.ok)return authFailure(body.status);
  const parsed=adminAccessUpdateSchema.safeParse(body.body);
  return parsed.success?changeAccess(db,actor,parsed.data):authFailure(400);
}
function read(request:Request,db:D1Database,actor:VerifiedSession){
  const params=new URL(request.url).searchParams;
  const cursor=params.getAll('cursor');
  if([...params.keys()].some(key=>key!=='cursor')||cursor.length>1||(cursor[0]?.length??0)>128)return authFailure(400);
  return readUsers(db,actor,cursor[0]??'');
}
export async function adminRoute(request:Request,env:AuthBindings|undefined){
  const mutation=new URL(request.url).pathname==='/api/app/admin/access';
  if(request.method!==(mutation?'POST':'GET'))return authFailure(405);
  if(mutation?!trustedMutation(request):!trustedRead(request))return authFailure(403);
  const config=localAuthConfig(env,request);
  if(!config)return authFailure(503);
  try{
    const actor=await verifiedSession(createLocalAuthProvider(config),request);
    if(!actor)return authFailure(401);
    return await (mutation?update(request,config.db,actor):read(request,config.db,actor));
  }catch{return authFailure(503)}
}
