import type { AnalyticsMetric } from '@full-saas/contracts';
import { localAuthConfig,type AuthBindings } from '../auth/config';
import { authFailure,trustedRead } from '../auth/http';
import { createLocalAuthProvider } from '../auth/provider';
import { verifiedSession } from '../auth/authorization';
import { readAnalytics,recordUsage } from './store';

/** This wraps only exact core handlers whose 200 response requires verified access.
 * Counts completed responses, not people/unique visits. Analytics is best effort. */
export async function trackSuccess(response:Promise<Response>,env:AuthBindings|undefined,metric:AnalyticsMetric){
  const result=await response;
  if(result.status===200&&env?.DB){
    try{await recordUsage(env.DB,metric)}catch{ /* optional analytics cannot fail the core operation */ }
  }
  return result;
}

export async function analyticsRoute(request:Request,env:AuthBindings|undefined){
  if(request.method!=='GET')return authFailure(405);
  if(new URL(request.url).search)return authFailure(400);
  if(!trustedRead(request))return authFailure(403);
  const config=localAuthConfig(env,request);
  if(!config)return authFailure(503);
  try{
    const actor=await verifiedSession(createLocalAuthProvider(config),request);
    return actor?await readAnalytics(config.db,actor):authFailure(401);
  }catch{return authFailure(503)}
}
