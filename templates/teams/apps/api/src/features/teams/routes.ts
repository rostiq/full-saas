import { tenantIdSchema,teamInviteCreateSchema,teamInviteAcceptSchema,teamInviteRevokeSchema,teamMemberRemoveSchema } from '@full-saas/contracts';
import { localAuthConfig,type AuthBindings } from '../auth/config';
import { authFailure,readAuthJson,trustedRead,trustedMutation } from '../auth/http';
import { createLocalAuthProvider } from '../auth/provider';
import { verifiedSession,type VerifiedSession } from '../auth/authorization';
import { readTeam,issueInvite,acceptInvite,revokeInvite,removeMember } from './store';

function getTeam(request:Request,db:D1Database,actor:VerifiedSession){
  const query=new URL(request.url).searchParams;
  if(query.size!==1||query.getAll('tenantId').length!==1)return authFailure(400);
  const id=tenantIdSchema.safeParse(query.get('tenantId'));
  return id.success?readTeam(db,actor,id.data):authFailure(400);
}
function mutateTeam(body:unknown,db:D1Database,actor:VerifiedSession,path:string){
  switch(path){
    case '/api/app/team/invite':{
      const value=teamInviteCreateSchema.safeParse(body);
      return value.success?issueInvite(db,actor,value.data.tenantId,value.data.email):authFailure(400);
    }
    case '/api/app/team/accept':{
      const value=teamInviteAcceptSchema.safeParse(body);
      return value.success?acceptInvite(db,actor,value.data.token):authFailure(400);
    }
    case '/api/app/team/revoke-invite':{
      const value=teamInviteRevokeSchema.safeParse(body);
      return value.success?revokeInvite(db,actor,value.data.tenantId,value.data.inviteId):authFailure(400);
    }
    default:{
      const value=teamMemberRemoveSchema.safeParse(body);
      return value.success?removeMember(db,actor,value.data):authFailure(400);
    }
  }
}
export async function teamsRoute(request:Request,env:AuthBindings|undefined){
  const url=new URL(request.url),get=url.pathname==='/api/app/team';
  if(request.method!==(get?'GET':'POST'))return authFailure(405);
  if(get?!trustedRead(request):!trustedMutation(request))return authFailure(403);
  const config=localAuthConfig(env,request);
  if(!config)return authFailure(503);
  try{
    const actor=await verifiedSession(createLocalAuthProvider(config),request);
    if(!actor)return authFailure(401);
    if(get)return await getTeam(request,config.db,actor);
    if(url.search)return authFailure(400);
    const body=await readAuthJson(request);
    return body.ok?await mutateTeam(body.body,config.db,actor,url.pathname):authFailure(body.status);
  }catch{return authFailure(503)}
}
