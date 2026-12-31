import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { tenantSummarySchema,tenantDirectorySchema,tenantRecordSchema,tenantRecordsSchema,tenantMaxOwned,tenantMaxRecords } from '@full-saas/contracts';
import { createTenant,createRecord,readRecords,listTenants } from '../apps/api/src/features/tenants/store';
import type { createApp } from '../apps/api/src/app';
import type { AuthBindings } from '../apps/api/src/features/auth/config';

export async function proveTenants(app:ReturnType<typeof createApp>,env:()=>AuthBindings,origin:string,admin:{cookie:string;user:{id:string}},member:{cookie:string;user:{id:string}}){
  const read=(cookie:string,path:string)=>app.request(origin+path,{headers:{Cookie:cookie}},env());
  const post=(cookie:string,path:string,body:unknown)=>app.request(origin+path,{method:'POST',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)},env());
  const directory='/api/app/tenants',records='/api/app/tenant/records';
  const a=tenantSummarySchema.parse(await (await post(admin.cookie,directory+'/create',{name:'Synthetic tenant A'})).json());
  const b=tenantSummarySchema.parse(await (await post(member.cookie,directory+'/create',{name:'Synthetic tenant B'})).json());
  expect(a.role).toBe('owner');expect(b.role).toBe('owner');expect(a.id).not.toBe(b.id);
  const own=(cookie:string)=>read(cookie,directory);
  expect(tenantDirectorySchema.parse(await (await own(admin.cookie)).json()).tenants).toEqual([a]);
  expect(tenantDirectorySchema.parse(await (await own(member.cookie)).json()).tenants).toEqual([b]);
  expect((await own('')).status).toBe(401);
  const data=(cookie:string,id:string)=>read(cookie,records+'?tenantId='+id);
  const add=(cookie:string,id:string,text:string)=>post(cookie,records+'/create',{tenantId:id,text});
  expect((await data(admin.cookie,b.id)).status).toBe(404);
  expect((await data(member.cookie,a.id)).status).toBe(404);
  expect((await add(admin.cookie,b.id,'forbidden')).status).toBe(404);
  expect((await add(member.cookie,a.id,'forbidden')).status).toBe(404);
  expect((await read(admin.cookie,records+'?tenantId='+a.id+'&tenantId='+b.id)).status).toBe(400);
  expect((await post(admin.cookie,records+'/create',{tenantId:a.id,text:'forbidden',userId:member.user.id})).status).toBe(400);
  const r=await add(admin.cookie,a.id,'Private tenant A note');
  expect(r.status).toBe(201);const note=tenantRecordSchema.parse(await r.json());
  expect((await add(member.cookie,b.id,'Private tenant B note')).status).toBe(201);
  const aData=await data(admin.cookie,a.id);expect(aData.headers.get('Cache-Control')).toBe('no-store');
  expect(tenantRecordsSchema.parse(await aData.json())).toEqual({tenant:a,records:[note]});
  const db=env().DB!;
  // Synthetic fixture only. No cross-user grant route exists in the base multi-tenant module.
  await expect(db.prepare("UPDATE app_tenant_member SET state='revoked',revision=1 WHERE tenant_id=? AND user_id=?").bind(a.id,admin.user.id).run()).rejects.toThrow();
  await expect(db.prepare("INSERT INTO app_tenant_record(record_id,tenant_id,created_by,text,created_at) VALUES(?,?,?,?,?)")
    .bind(randomUUID(),a.id,member.user.id,'foreign',Date.now()).run()).rejects.toThrow();
  await db.prepare("INSERT INTO app_tenant_member(tenant_id,user_id,role,joined_at) VALUES(?,?,'member',?)").bind(a.id,member.user.id,Date.now()).run();
  const scoped=tenantRecordsSchema.parse(await (await data(member.cookie,a.id)).json());
  expect(scoped.tenant.role).toBe('member');expect(scoped.records).toEqual([note]);
  expect((await add(member.cookie,a.id,'Authorized member note')).status).toBe(201);
  // Revoke after provider session verification but immediately before the scoped INSERT executes.
  let revoked=false;
  function wrap(stmt:D1PreparedStatement):D1PreparedStatement{
    return new Proxy(stmt,{get(target,key){
      if(key==='bind')return (...args:unknown[])=>wrap(target.bind(...args));
      if(key==='run')return async()=>{
        await db.prepare("UPDATE app_tenant_member SET state='revoked',revision=1 WHERE tenant_id=? AND user_id=?").bind(a.id,member.user.id).run();
        revoked=true;return target.run();
      };
      const value=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;
    }});
  }
  const racingDb=new Proxy(db,{get(target,key){
    if(key==='prepare')return (sql:string)=>{
      const stmt=target.prepare(sql);
      return sql.includes('INSERT INTO app_tenant_record')?wrap(stmt):stmt;
    };
    const value=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;
  }});
  const raced=await app.request(origin+records+'/create',{method:'POST',headers:{Cookie:member.cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({tenantId:a.id,text:'raced forbidden note'})},{...env(),DB:racingDb});
  expect(revoked).toBe(true);expect(raced.status).toBe(404);
  expect((await data(member.cookie,a.id)).status).toBe(404);expect((await add(member.cookie,a.id,'revoked')).status).toBe(404);
  expect(tenantDirectorySchema.parse(await (await own(member.cookie)).json()).tenants).toEqual([b]);
}
export async function proveTenantLimits(db:D1Database){
  const stamp=new Date().toISOString(),expiry=new Date(Date.now()+60_000).toISOString(),sessionId=randomUUID();
  await db.prepare('INSERT INTO session(id,expiresAt,token,createdAt,updatedAt,userId) VALUES(?,?,?,?,?,?)').bind(sessionId,expiry,randomUUID(),stamp,stamp,'existing-admin').run();
  const actor={sessionId,user:{id:'existing-admin',name:'Synthetic Admin',email:'existing-admin@example.invalid',emailVerified:true as const}};
  const replies=await Promise.all(Array.from({length:tenantMaxOwned+1},(_,index)=>createTenant(db,actor,'Synthetic '+index)));
  expect(replies.filter(r=>r.status===201)).toHaveLength(tenantMaxOwned);
  expect(replies.filter(r=>r.status===409)).toHaveLength(1);
  expect((await db.prepare("SELECT count(*) AS n FROM app_tenant_member WHERE user_id='existing-admin' AND role='owner'").first())?.n).toBe(tenantMaxOwned);
  const directory=tenantDirectorySchema.parse(await (await listTenants(db,actor)).json());
  const id=directory.tenants[0]!.id;
  await db.prepare(`WITH RECURSIVE n(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM n WHERE x<?)
    INSERT INTO app_tenant_record(record_id,tenant_id,created_by,text,created_at)
    SELECT printf('00000000-0000-4000-8000-%012x',x),?,'existing-admin','Synthetic',? FROM n`).bind(tenantMaxRecords,id,Date.now()).run();
  expect((await createRecord(db,actor,id,'over cap')).status).toBe(409);
  expect(tenantRecordsSchema.parse(await (await readRecords(db,actor,id)).json()).records).toHaveLength(tenantMaxRecords);
  await db.prepare('DELETE FROM session WHERE id=?').bind(sessionId).run();
  expect((await listTenants(db,actor)).status).toBe(401);
  expect((await createTenant(db,actor,'stale')).status).toBe(401);
  expect((await readRecords(db,actor,id)).status).toBe(404);expect((await createRecord(db,actor,id,'stale')).status).toBe(404);
}
