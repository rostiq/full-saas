import { verifiedSessionPredicate,type VerifiedSession } from '../auth/authorization';

/** The exact current verified auth session is reasserted inside every tenant statement. */
export const tenantViewer=`SELECT u.id FROM session s JOIN "user" u ON u.id=s.userId WHERE ${verifiedSessionPredicate}`;
export const tenantViewerArgs=(actor:VerifiedSession)=>[actor.sessionId,actor.user.id,actor.user.email] as const;
/** Explicit scope is always bound separately after viewer arguments. Global account
 * administrators are not tenant members by virtue of their platform role. */
export const tenantScope=`SELECT t.tenant_id AS tenantId,t.name,t.created_at AS tenantCreatedAt,m.role,v.id AS viewerId
  FROM viewer v JOIN app_tenant_member m ON m.user_id=v.id JOIN app_tenant t ON t.tenant_id=m.tenant_id
  WHERE m.state='active' AND t.tenant_id=?`;
