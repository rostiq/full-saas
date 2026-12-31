import { notificationQuerySchema,notificationReadSchema } from '@full-saas/contracts';
import { localAuthConfig,type AuthBindings } from '../auth/config';
import { authFailure,readAuthJson,trustedMutation } from '../auth/http';
import { createLocalAuthProvider } from '../auth/provider';
import { verifiedSession } from '../auth/authorization';
import { readNotifications,markNotificationRead } from './store';

export async function notificationsRoute(request:Request,env:AuthBindings|undefined){
  if(request.method!=='POST')return authFailure(405);
  if(!trustedMutation(request))return authFailure(403);
  const config=localAuthConfig(env,request);
  if(!config)return authFailure(503);
  try{
    const session=await verifiedSession(createLocalAuthProvider(config),request);
    if(!session)return authFailure(401);
    const body=await readAuthJson(request);
    if(!body.ok)return authFailure(body.status);
    if(new URL(request.url).pathname==='/api/app/notifications/query'){
      const input=notificationQuerySchema.safeParse(body.body);
      return input.success?await readNotifications(config.db,session,input.data.cursor):authFailure(400);
    }
    const input=notificationReadSchema.safeParse(body.body);
    return input.success?await markNotificationRead(config.db,session,input.data.id):authFailure(400);
  }catch{return authFailure(503)}
}
