import { expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { apiKeyIssueSchema,apiKeyListSchema,apiKeyMaxActive,apiKeyMaxRetained,apiKeyLifetimeMs,type AuthIdentity } from '@full-saas/contracts';
import type { createApp } from '../apps/api/src/app';
import type { AuthBindings } from '../apps/api/src/features/auth/config';
import { generateApiKey,digestKey } from '../apps/api/src/features/api-keys/crypto';
import { apiKeyProfile,issueApiKey,listApiKeys,revokeApiKey } from '../apps/api/src/features/api-keys/store';
type App=ReturnType<typeof createApp>;
type Env=()=>AuthBindings;
type Account={user:AuthIdentity;cookie:string};
function client(app:App,env:Env,cookie:string,origin:string){
  const root=origin+'/api/app/api-keys';
  const post=(path:string,data:unknown,headers:Record<string,string>={})=>app.request(root+path,{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(data)},env());
  return {list:()=>app.request(root,{headers:{Cookie:cookie}},env()),
    create:(label:string,headers?:Record<string,string>)=>post('/create',{label},headers),
    revoke:(id:string)=>post('/revoke',{id}),
    profile:(token:string,headers:Record<string,string>={})=>app.request(origin+'/api/token/profile',{headers:{Authorization:'Bearer '+token,...headers}},env())};
}
export async function proveOwnKeys(app:App,env:Env,cookie:string,origin:string){
  const own=client(app,env,cookie,origin),anonymous=client(app,env,'',origin),db=env().DB;
  if(!db)throw Error('Synthetic database missing');
  expect((await anonymous.list()).status).toBe(401);
  expect((await anonymous.create('fixture')).status).toBe(401);
  expect((await own.create('fixture',{Origin:'https://foreign.invalid'})).status).toBe(403);
  expect((await own.create('')).status).toBe(400);
  const response=await own.create('fixture-read');
  expect(response.status).toBe(201);expect(response.headers.get('Cache-Control')).toBe('no-store');
  const {key,token}=apiKeyIssueSchema.parse(await response.json());
  const stored=await db.prepare('SELECT key_digest FROM app_api_key WHERE key_id=?').bind(key.id).first<{key_digest:string}>();
  // Never print the actual synthetic bearer, even in assertion messages.
  expect(stored?.key_digest===await digestKey(token)).toBe(true);
  expect(stored?.key_digest===token).toBe(false);
  const listed=await (await own.list()).json();
  expect(JSON.stringify(listed).includes(token)).toBe(false);
  expect(apiKeyListSchema.parse(listed).keys).toEqual([key]);
  expect((await own.profile(token)).status).toBe(200);
  expect((await own.profile(token,{Origin:'https://foreign.invalid'})).status).toBe(403);
  expect((await own.profile('invalid')).status).toBe(401);
  expect((await app.request(origin+'/api/token/profile',{headers:{Cookie:cookie}},env())).status).toBe(401);
  expect((await app.request(origin+'/api/app/profile',{headers:{Authorization:'Bearer '+token}},env())).status).toBe(401);
  expect((await app.request(origin+'/api/token/profile?userId=foreign',{headers:{Authorization:'Bearer '+token}},env())).status).toBe(400);
  const revoked=await own.revoke(key.id);
  expect(revoked.status).toBe(200);
  const receipt=await revoked.json();
  expect(await (await own.revoke(key.id)).json()).toEqual(receipt);
  expect((await own.profile(token)).status).toBe(401);
  await expect(db.prepare("UPDATE app_api_key SET label='changed' WHERE key_id=?").bind(key.id).run()).rejects.toThrow();
  await expect(db.prepare('DELETE FROM app_api_key WHERE key_id=?').bind(key.id).run()).rejects.toThrow();
  for(let i=0;i<apiKeyMaxActive-1;i++)expect((await own.create('fixture-'+i)).status).toBe(201);
  const competing=await Promise.all([own.create('last-1'),own.create('last-2')]);
  expect(competing.map(value=>value.status).sort()).toEqual([201,409]);
  const all=apiKeyListSchema.parse(await (await own.list()).json()).keys;
  expect(all.filter(key=>key.status==='active')).toHaveLength(apiKeyMaxActive);
  await proveDirectActiveCap(db,key.id);
  for(const key of all.filter(key=>key.status==='active'))expect((await own.revoke(key.id)).status).toBe(200);
}
async function insertSyntheticKey(db:D1Database,owner:string,revision:number,createdAt:number){
  const generated=await generateApiKey(),id=randomUUID();
  await db.prepare("INSERT INTO app_api_key(key_id,owner_user_id,key_digest,label,scope,credential_revision,created_at,expires_at) VALUES(?,?,?,?,'profile:read',?,?,?)")
    .bind(id,owner,generated.digest,'synthetic history',revision,createdAt,createdAt+apiKeyLifetimeMs).run();
  return id;
}
async function proveDirectActiveCap(db:D1Database,id:string){
  const owner=await db.prepare('SELECT owner_user_id,credential_revision FROM app_api_key WHERE key_id=?').bind(id).first<{owner_user_id:string;credential_revision:number}>();
  if(!owner)throw Error('Synthetic key owner missing');
  await expect(insertSyntheticKey(db,owner.owner_user_id,owner.credential_revision,Date.now())).rejects.toThrow();
}
async function proveRetainedCap(db:D1Database,user:AuthIdentity,revision:number,expiredAt:number){
  for(let i=0;i<apiKeyMaxRetained-2;i++){
    const id=await insertSyntheticKey(db,user.id,revision,expiredAt);
    await db.prepare('UPDATE app_api_key SET revoked_at=? WHERE key_id=?').bind(Date.now(),id).run();
  }
  await expect(insertSyntheticKey(db,user.id,revision,expiredAt)).rejects.toThrow();
  const sessionId=randomUUID(),timestamp=new Date().toISOString(),expires=new Date(Date.now()+60_000).toISOString();
  await db.prepare('INSERT INTO session(id,expiresAt,token,createdAt,updatedAt,userId) VALUES(?,?,?,?,?,?)')
    .bind(sessionId,expires,'synthetic-retained-session',timestamp,timestamp,user.id).run();
  expect((await issueApiKey(db,{user,sessionId},'over retained limit')).status).toBe(409);
}
export async function proveKeyIsolation(app:App,env:Env,admin:Account,member:Account,origin:string){
  const a=client(app,env,admin.cookie,origin),b=client(app,env,member.cookie,origin);
  const first=apiKeyIssueSchema.parse(await (await a.create('admin fixture')).json()),second=apiKeyIssueSchema.parse(await (await b.create('member fixture')).json());
  expect((await (await a.profile(first.token)).json()).userId).toBe(admin.user.id);
  expect((await (await b.profile(second.token)).json()).userId).toBe(member.user.id);
  expect(apiKeyListSchema.parse(await (await a.list()).json()).keys.some(key=>key.id===second.key.id)).toBe(false);
  expect(apiKeyListSchema.parse(await (await b.list()).json()).keys.some(key=>key.id===first.key.id)).toBe(false);
  expect((await a.revoke(second.key.id)).status).toBe(404);
  expect((await b.revoke(first.key.id)).status).toBe(404);
  return new Map([[admin.user.id,first],[member.user.id,second]]);
}
export async function captureKeySessions(db:D1Database,accounts:readonly Account[]){
  const ids=new Map<string,string>();
  for(const account of accounts){
    const row=await db.prepare('SELECT id FROM session WHERE userId=? LIMIT 1').bind(account.user.id).first<{id:string}>();
    if(!row)throw Error('Missing synthetic key session');
    ids.set(account.user.id,row.id);
  }
  return ids;
}
export async function proveRevokedKeys(app:App,env:Env,origin:string,db:D1Database,user:AuthIdentity,sessions:ReadonlyMap<string,string>,keys:Awaited<ReturnType<typeof proveKeyIsolation>>){
  const sessionId=sessions.get(user.id),issued=keys.get(user.id);
  if(!sessionId||!issued)throw Error('Missing synthetic key or prior session');
  const stale={user,sessionId};
  expect((await client(app,env,'',origin).profile(issued.token)).status).toBe(401);
  expect((await listApiKeys(db,stale)).status).toBe(401);
  expect((await issueApiKey(db,stale,'revoked session')).status).toBe(401);
  expect((await revokeApiKey(db,stale,issued.key.id)).status).toBe(401);
}
export async function proveKeyRevision(db:D1Database){
  // Isolated pre-existing-account migration fixture; no real user or cloud.
  const user={id:'existing-member',email:'existing-member@example.invalid',name:'existing-member',emailVerified:true as const};
  const sessionId=randomUUID(),timestamp=new Date().toISOString(),expires=new Date(Date.now()+60_000).toISOString();
  await db.prepare('INSERT INTO session(id,expiresAt,token,createdAt,updatedAt,userId) VALUES(?,?,?,?,?,?)').bind(sessionId,expires,'synthetic-key-session',timestamp,timestamp,user.id).run();
  const created=apiKeyIssueSchema.parse(await (await issueApiKey(db,{user,sessionId},'revision proof')).json());
  expect((await apiKeyProfile(db,created.token)).status).toBe(200);
  // API keys intentionally do not depend on an ordinary browser session logout.
  await db.prepare('DELETE FROM session WHERE id=?').bind(sessionId).run();
  expect((await apiKeyProfile(db,created.token)).status).toBe(200);
  for(const state of ['suspended','active']){
    await db.prepare("UPDATE app_account_access SET state=?,revision=revision+1,last_operation_id=?,last_actor_user_id='existing-admin' WHERE user_id=?").bind(state,randomUUID(),user.id).run();
    expect((await apiKeyProfile(db,created.token)).status).toBe(401);
  }
  const row=await db.prepare('SELECT credential_revision FROM "user" WHERE id=?').bind(user.id).first<{credential_revision:number}>();
  if(!row)throw Error('Missing synthetic credential revision');
  // Historical expired key with the CURRENT revision still never authorizes.
  const expired=await generateApiKey(),createdAt=Date.now()-apiKeyLifetimeMs-1000;
  await db.prepare("INSERT INTO app_api_key(key_id,owner_user_id,key_digest,label,scope,credential_revision,created_at,expires_at) VALUES(?,?,?,?,'profile:read',?,?,?)")
    .bind(randomUUID(),user.id,expired.digest,'expired fixture',row.credential_revision,createdAt,createdAt+apiKeyLifetimeMs).run();
  expect((await apiKeyProfile(db,expired.token)).status).toBe(401);
  await proveRetainedCap(db,user,row.credential_revision,createdAt);
}
