import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import {
  teamInviteIssueSchema,teamDirectorySchema,teamJoinedSchema,teamMemberSchema,tenantSummarySchema,
  tenantDirectorySchema,teamInviteMaxPending,teamInviteLifetimeMs,
} from '@full-saas/contracts';
import { issueInvite,acceptInvite } from '../apps/api/src/features/teams/store';
import { generateOpaqueSecret } from '../apps/api/src/features/auth/opaque-secret';
import type { createApp } from '../apps/api/src/app';
import type { AuthBindings } from '../apps/api/src/features/auth/config';
import type { VerifiedSession } from '../apps/api/src/features/auth/authorization';

type Identity={cookie:string;user:{id:string;email:string}};
export async function proveTeams(app:ReturnType<typeof createApp>,env:()=>AuthBindings,origin:string,admin:Identity,member:Identity){
  const root='/api/app/team';
  const get=(cookie:string,path= root)=>app.request(origin+path,{headers:{Cookie:cookie}},env());
  const post=(cookie:string,path:string,body:unknown)=>app.request(origin+path,{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)},env());
  const create=async(name:string)=>tenantSummarySchema.parse(await (await post(admin.cookie,'/api/app/tenants/create',{name})).json());
  const team=await create('Synthetic teams workspace'),tenantId=team.id;
  const path=root+'?tenantId='+tenantId;
  const ownerTeam=async()=>teamDirectorySchema.parse(await (await get(admin.cookie,path)).json());
  expect((await get(member.cookie,path)).status).toBe(404);
  const foreign=tenantDirectorySchema.parse(await (await get(member.cookie,'/api/app/tenants')).json()).tenants.find(t=>t.role==='owner')!;
  expect((await get(admin.cookie,root+'?tenantId='+foreign.id)).status).toBe(404);
  expect((await post(member.cookie,root+'/invite',{tenantId,email:member.user.email})).status).toBe(404);
  expect((await post(admin.cookie,root+'/invite',{tenantId,email:admin.user.email})).status).toBe(409);
  const invite=async(email=member.user.email)=>{
    const r=await post(admin.cookie,root+'/invite',{tenantId,email});expect(r.status).toBe(201);
    expect(r.headers.get('Cache-Control')).toBe('no-store');return teamInviteIssueSchema.parse(await r.json());
  };
  const accept=(cookie:string,token:string)=>post(cookie,root+'/accept',{token});
  const first=await invite();
  expect((await post(admin.cookie,root+'/invite',{tenantId,email:member.user.email})).status).toBe(409);
  expect((await accept(admin.cookie,first.token)).status).toBe(404);
  const db=env().DB!;
  const stored=await db.prepare('SELECT token_digest AS digest,target_user_id AS target FROM app_team_invite WHERE invite_id=?').bind(first.invite.id).first<{digest:string;target:string}>();
  expect(stored?.digest).toMatch(/^[0-9a-f]{64}$/u);expect(stored?.digest).not.toBe(first.token);expect(stored?.target).toBe(member.user.id);
  expect(JSON.stringify(await ownerTeam())).not.toContain(first.token);
  const results=await Promise.all([accept(member.cookie,first.token),accept(member.cookie,first.token)]);
  expect(results.map(r=>r.status).sort()).toEqual([200,404]);
  expect(teamJoinedSchema.parse(await results.find(r=>r.ok)!.json())).toEqual({tenantId});
  expect((await get(member.cookie,'/api/app/tenant/records?tenantId='+tenantId)).status).toBe(200);
  const active=(await ownerTeam()).members.find(m=>m.userId===member.user.id)!;expect(active).toMatchObject({role:'member',state:'active',revision:0});
  await expect(db.prepare("UPDATE app_tenant_member SET state='revoked',revision=1 WHERE tenant_id=? AND user_id=?").bind(tenantId,member.user.id).run()).rejects.toThrow();
  const removeInput={tenantId,userId:member.user.id,expectedRevision:0,operationId:randomUUID()};
  expect((await post(member.cookie,root+'/remove-member',removeInput)).status).toBe(404);
  expect((await post(admin.cookie,root+'/remove-member',{...removeInput,userId:admin.user.id})).status).toBe(409);
  expect((await post(admin.cookie,root+'/remove-member',{...removeInput,expectedRevision:3})).status).toBe(409);
  const removal=await post(admin.cookie,root+'/remove-member',removeInput);expect(removal.status).toBe(200);
  const removed=teamMemberSchema.parse(await removal.json());expect(removed).toMatchObject({state:'revoked',revision:1});
  expect(teamMemberSchema.parse(await (await post(admin.cookie,root+'/remove-member',removeInput)).json())).toEqual(removed);
  expect((await get(member.cookie,'/api/app/tenant/records?tenantId='+tenantId)).status).toBe(404);
  expect((await accept(member.cookie,first.token)).status).toBe(404);
  const second=await invite();
  expect((await accept(member.cookie,second.token)).status).toBe(200);
  expect((await ownerTeam()).members.find(m=>m.userId===member.user.id)).toMatchObject({state:'active',revision:2});
  expect((await post(admin.cookie,root+'/remove-member',removeInput)).status).toBe(409);
  expect((await post(admin.cookie,root+'/remove-member',{...removeInput,expectedRevision:2,operationId:randomUUID()})).status).toBe(200);
  const cancelled=await invite();
  expect((await post(admin.cookie,root+'/revoke-invite',{tenantId,inviteId:cancelled.invite.id})).status).toBe(200);
  expect((await accept(member.cookie,cancelled.token)).status).toBe(404);
  expect((await db.prepare('SELECT count(*) AS n FROM app_team_revocation WHERE tenant_id=?').bind(tenantId).first())?.n).toBe(2);
  const cap=await create('Synthetic invitation quota');
  const issued=await Promise.all(Array.from({length:teamInviteMaxPending+1},(_,i)=>post(admin.cookie,root+'/invite',{tenantId:cap.id,email:'quota-'+i+'@example.invalid'})));
  expect(issued.filter(r=>r.status===201)).toHaveLength(teamInviteMaxPending);
  expect(issued.filter(r=>r.status===409)).toHaveLength(1);
}
async function fixtureSession(db:D1Database,id:string):Promise<VerifiedSession>{
  const sessionId=randomUUID(),stamp=new Date().toISOString();
  await db.prepare('INSERT INTO session(id,expiresAt,token,createdAt,updatedAt,userId) VALUES(?,?,?,?,?,?)')
    .bind(sessionId,new Date(Date.now()+60_000).toISOString(),randomUUID(),stamp,stamp,id).run();
  return {sessionId,user:{id,name:id,email:id+'@example.invalid',emailVerified:true}};
}
export async function proveTeamIssuerFence(db:D1Database){
  const owner=await fixtureSession(db,'existing-admin'),member=await fixtureSession(db,'existing-member');
  const tenant=await db.prepare("SELECT tenant_id AS id FROM app_tenant WHERE owner_user_id='existing-admin' ORDER BY tenant_id LIMIT 1").first<{id:string}>();
  if(!tenant)throw Error('Tenant upgrade fixture missing');
  const {token,digest}=await generateOpaqueSecret('fst_'),created=Date.now()-2*teamInviteLifetimeMs;
  const revision=await db.prepare('SELECT credential_revision AS revision FROM "user" WHERE id=?').bind(owner.user.id).first<{revision:number}>();
  if(!revision)throw Error('Issuer revision missing');
  await db.prepare(`INSERT INTO app_team_invite(invite_id,tenant_id,issuer_user_id,issuer_revision,target_email,target_user_id,token_digest,created_at,expires_at)
    VALUES(?,?,?,?,?,?,?,?,?)`).bind(randomUUID(),tenant.id,owner.user.id,revision.revision,member.user.email,member.user.id,digest,created,created+teamInviteLifetimeMs).run();
  expect((await acceptInvite(db,member,token)).status).toBe(404);
  const current=teamInviteIssueSchema.parse(await (await issueInvite(db,owner,tenant.id,member.user.email)).json());
  // Synthetic provider-independent credential revision change only; earlier core
  // tests prove that suspension/password recovery increments this revision.
  await db.prepare('UPDATE "user" SET credential_revision=credential_revision+1 WHERE id=?').bind(owner.user.id).run();
  expect((await acceptInvite(db,member,current.token)).status).toBe(404);
  expect((await db.prepare('SELECT count(*) AS n FROM app_tenant_member WHERE tenant_id=? AND user_id=?').bind(tenant.id,member.user.id).first())?.n).toBe(0);
}
