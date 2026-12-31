import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { adminUserSchema,type Credential } from '@full-saas/contracts';
import type { createApp } from '../apps/api/src/app';
import type { AuthBindings } from '../apps/api/src/features/auth/config';

export async function approveSecondFixture(app:ReturnType<typeof createApp>,env:()=>AuthBindings,origin:string,admin:Credential,second:Credential){
  const post=(route:string,body:unknown,cookie='')=>app.request(origin+route,{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)},env());
  expect((await post('/api/auth/sign-in/email',{email:second.email,password:second.password})).status).toBe(401);
  const login=await post('/api/auth/sign-in/email',{email:admin.email,password:admin.password});expect(login.status).toBe(200);
  const cookie=login.headers.getSetCookie().find(value=>value.includes('session_token='))?.split(';')[0]??'';
  const db=env().DB!;
  const unverified=await db.prepare('SELECT u.id,a.revision FROM "user" u JOIN app_account_access a ON a.user_id=u.id WHERE u.emailVerified=0 LIMIT 1').first<{id:string;revision:number}>();
  if(!unverified)throw Error('Missing synthetic unverified applicant');
  expect((await post('/api/app/admin/access',{userId:unverified.id,role:'member',state:'active',expectedRevision:unverified.revision,operationId:randomUUID()},cookie)).status).toBe(409);
  const target=await db.prepare('SELECT u.id,a.state,a.revision FROM "user" u JOIN app_account_access a ON a.user_id=u.id WHERE u.email=?').bind(second.email).first<{id:string;state:string;revision:number}>();
  expect(target).toMatchObject({state:'suspended',revision:0});
  const approved=await post('/api/app/admin/access',{userId:target?.id,role:'member',state:'active',expectedRevision:0,operationId:randomUUID()},cookie);
  expect(approved.status).toBe(200);
  expect(adminUserSchema.parse(await approved.json())).toMatchObject({role:'member',state:'active',revision:1});
}
export async function approvePendingGoogleFixture(db:D1Database,email:string){
  const candidate=await db.prepare('SELECT id FROM "user" WHERE email=?').bind(email).first<{id:string}>();
  const approver=await db.prepare("SELECT user_id AS id FROM app_account_access WHERE role='admin' AND state='active'").first<{id:string}>();
  if(!candidate||!approver)throw Error('Missing pending synthetic Google identity');
  expect((await db.prepare('SELECT state FROM app_account_access WHERE user_id=?').bind(candidate.id).first())?.state).toBe('suspended');
  expect((await db.prepare('SELECT count(*) AS n FROM session WHERE userId=?').bind(candidate.id).first())?.n).toBe(0);
  // Isolated synthetic test fixture, with the same immutable audited transition
  // verified for the real HTTP admin approval route in approveSecondFixture.
  await db.prepare("UPDATE app_account_access SET state='active',revision=1,last_operation_id=?,last_actor_user_id=? WHERE user_id=? AND state='suspended' AND revision=0").bind(randomUUID(),approver.id,candidate.id).run();
}
