import type { AdminUser } from '@full-saas/contracts';
import type { Messages } from '../preferences/messages';
export function accountStateLabel(user:AdminUser,copy:Messages){
  return user.state==='suspended'&&user.revision===0?copy.pendingApproval:copy[user.state];
}
