import { storageDeleteSchema,storageIdSchema } from '@full-saas/contracts';
import { localAuthConfig,type AuthBindings } from '../auth/config';
import { authFailure,readAuthJson,trustedMutation,trustedRead } from '../auth/http';
import { createLocalAuthProvider } from '../auth/provider';
import { verifiedSession,type VerifiedSession } from '../auth/authorization';
import { readUpload } from './body';
import { listPrivateFiles,uploadPrivateFile,downloadPrivateFile,removePrivateFile } from './store';

async function write(request:Request,db:D1Database,session:VerifiedSession,path:string){
  if(path==='/api/app/storage/upload'){
    const input=await readUpload(request);
    return input.ok?uploadPrivateFile(db,session,input.data.name,input.data.bytes):authFailure(input.status);
  }
  const body=await readAuthJson(request);
  if(!body.ok)return authFailure(body.status);
  const parsed=storageDeleteSchema.safeParse(body.body);
  return parsed.success?removePrivateFile(db,session,parsed.data.id):authFailure(400);
}
function read(db:D1Database,session:VerifiedSession,path:string){
  if(path==='/api/app/storage')return listPrivateFiles(db,session);
  const parsed=storageIdSchema.safeParse(path.slice('/api/app/storage/file/'.length));
  return parsed.success?downloadPrivateFile(db,session,parsed.data):authFailure(404);
}
export async function storageRoute(request:Request,env:AuthBindings|undefined){
  const path=new URL(request.url).pathname;
  const get=path==='/api/app/storage'||path.startsWith('/api/app/storage/file/');
  if(request.method!==(get?'GET':'POST'))return authFailure(405);
  if(get?!trustedRead(request):!trustedMutation(request))return authFailure(403);
  const config=localAuthConfig(env,request);
  if(!config)return authFailure(503);
  try{
    const session=await verifiedSession(createLocalAuthProvider(config),request);
    if(!session)return authFailure(401);
    return await (get?read(config.db,session,path):write(request,config.db,session,path));
  }catch{return authFailure(503)}
}
