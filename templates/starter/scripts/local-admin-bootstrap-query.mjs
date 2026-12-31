/** Query for an explicitly selected verified local credential. Hex encodes the
 * email as data, not SQL syntax, across the Wrangler CLI boundary. */
export function bootstrapQuery(email){
  if(typeof email!=='string'||email.length>320||!email.includes('@')||/\s/.test(email)||Array.from(email,char=>char.charCodeAt(0)).some(code=>code<32||code===127))throw Error('Supply one exact email address.');
  const hex=Buffer.from(email.toLowerCase(),'utf8').toString('hex');
  return `INSERT INTO app_first_administrator(singleton,user_id,granted_at)
    SELECT 1,u.id,CAST(unixepoch('subsec')*1000 AS INTEGER)
    FROM "user" u JOIN account a ON a.userId=u.id AND a.providerId='credential' AND a.accountId=u.id
    WHERE u.email=CAST(X'${hex}' AS TEXT) AND u.emailVerified=1 AND a.password IS NOT NULL
    ON CONFLICT(singleton) DO NOTHING RETURNING singleton`;
}
