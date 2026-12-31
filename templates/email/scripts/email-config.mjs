const plainEmail=/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/u;
const mailId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
export const limits=Object.freeze({hourMs:3_600_000,dayMs:86_400_000,hourly:3,daily:10,retained:1000,attempts:3,leaseMs:30_000,timeoutMs:10_000,responseBytes:8192});
export function validEmail(value){return typeof value==='string'&&value.length<=254&&plainEmail.test(value)}
export function validMailId(value){return typeof value==='string'&&mailId.test(value)}
export function validKey(value){return typeof value==='string'&&/^re_[A-Za-z0-9_-]{8,192}$/u.test(value)}
export function emailConfig(env,send=false){
  const mode=env.FULL_SAAS_EMAIL_MODE,from=env.FULL_SAAS_EMAIL_FROM,recipient=env.FULL_SAAS_EMAIL_RECIPIENT,key=env.FULL_SAAS_RESEND_API_KEY;
  if(mode!=='resend-local'||!validEmail(from)||!validEmail(recipient)||recipient!==recipient.toLowerCase())return null;
  if(send&&!validKey(key))return null;
  return {from,recipient,key:send?key:null};
}
