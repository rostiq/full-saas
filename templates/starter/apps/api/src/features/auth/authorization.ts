import { authIdentitySchema,type AuthIdentity } from '@full-saas/contracts';
import { providerRequest } from './http';
import type { LocalAuthProvider } from './provider';

export type VerifiedSession={user:AuthIdentity;sessionId:string};
/** Provider verifies the cookie. A later scoped SQL operation must still
 * reassert the exact persisted session and account before returning resources. */
export async function verifiedSession(auth:LocalAuthProvider,request:Request):Promise<VerifiedSession|null>{
  const data=await auth.api.getSession({headers:providerRequest(request).headers});
  if(!data)return null;
  const identity=authIdentitySchema.safeParse(data.user);
  return identity.success?{user:identity.data,sessionId:data.session.id}:null;
}
export const activeAccessPredicate=`EXISTS(SELECT 1 FROM app_account_access access WHERE access.user_id=u.id AND access.state='active')`;
export const verifiedSessionPredicate=`s.id=? AND s.userId=? AND u.email=? AND u.emailVerified=1 AND julianday(s.expiresAt)>julianday('now') AND ${activeAccessPredicate}`;
