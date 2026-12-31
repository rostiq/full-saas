import { tenantDirectorySchema,tenantSummarySchema,tenantRecordsSchema,tenantRecordSchema,tenantMaxMemberships,tenantMaxOwned,tenantMaxRecords } from '@full-saas/contracts';
import type { VerifiedSession } from '../auth/authorization';
import { authReply,authFailure } from '../auth/http';
import { tenantViewer,tenantViewerArgs,tenantScope } from './scope';

export async function listTenants(db:D1Database,actor:VerifiedSession){
  const {results}=await db.prepare(`WITH viewer AS (${tenantViewer})
    SELECT t.tenant_id AS id,t.name,m.role,t.created_at AS createdAt
    FROM viewer v LEFT JOIN app_tenant_member m ON m.user_id=v.id AND m.state='active'
    LEFT JOIN app_tenant t ON t.tenant_id=m.tenant_id ORDER BY t.created_at DESC,t.tenant_id LIMIT ?`)
    .bind(...tenantViewerArgs(actor),tenantMaxMemberships).all<{id:string|null}>();
  if(!results.length)return authFailure(401);
  return authReply(200,tenantDirectorySchema.parse({tenants:results.filter(row=>row.id!==null)}));
}
function capacity(){return authReply(409,{error:{code:'TENANT_LIMIT',message:'Tenant capacity reached'}})}
export async function createTenant(db:D1Database,actor:VerifiedSession,name:string){
  const id=crypto.randomUUID(),createdAt=Date.now();
  const result=await db.prepare(`WITH viewer AS (${tenantViewer}) INSERT INTO app_tenant(tenant_id,owner_user_id,name,created_at)
    SELECT ?,v.id,?,? FROM viewer v WHERE (SELECT count(*) FROM app_tenant WHERE owner_user_id=v.id)<?
      AND (SELECT count(*) FROM app_tenant_member WHERE user_id=v.id AND state='active')<? RETURNING tenant_id AS id`)
    .bind(...tenantViewerArgs(actor),id,name,createdAt,tenantMaxOwned,tenantMaxMemberships).first<{id:string}>();
  if(result?.id!==id)return await db.prepare(tenantViewer).bind(...tenantViewerArgs(actor)).first()?capacity():authFailure(401);
  return authReply(201,tenantSummarySchema.parse({id,name,role:'owner',createdAt}));
}
type ScopeRow={tenantId:string;name:string;tenantCreatedAt:number;role:string;id:string|null;text:string|null;createdAt:number|null};
export async function readRecords(db:D1Database,actor:VerifiedSession,tenantId:string){
  const {results}=await db.prepare(`WITH viewer AS (${tenantViewer}),scope AS (${tenantScope})
    SELECT s.tenantId,s.name,s.tenantCreatedAt,s.role,r.record_id AS id,r.text,r.created_at AS createdAt
    FROM scope s LEFT JOIN app_tenant_record r ON r.tenant_id=s.tenantId ORDER BY r.created_at DESC,r.record_id LIMIT ?`)
    .bind(...tenantViewerArgs(actor),tenantId,tenantMaxRecords).all<ScopeRow>();
  const first=results[0];
  if(!first)return authFailure(404);
  const tenant={id:first.tenantId,name:first.name,role:first.role,createdAt:first.tenantCreatedAt};
  const records=results.filter(row=>row.id!==null).map(row=>({id:row.id,text:row.text,createdAt:row.createdAt}));
  return authReply(200,tenantRecordsSchema.parse({tenant,records}));
}
export async function createRecord(db:D1Database,actor:VerifiedSession,tenantId:string,text:string){
  const id=crypto.randomUUID(),createdAt=Date.now();
  const result=await db.prepare(`WITH viewer AS (${tenantViewer}),scope AS (${tenantScope})
    INSERT INTO app_tenant_record(record_id,tenant_id,created_by,text,created_at)
    SELECT ?,s.tenantId,s.viewerId,?,? FROM scope s WHERE (SELECT count(*) FROM app_tenant_record WHERE tenant_id=s.tenantId)<?`)
    .bind(...tenantViewerArgs(actor),tenantId,id,text,createdAt,tenantMaxRecords).run();
  if(result.meta.changes!==1){
    return await db.prepare(`WITH viewer AS (${tenantViewer}) ${tenantScope}`).bind(...tenantViewerArgs(actor),tenantId).first()?capacity():authFailure(404);
  }
  return authReply(201,tenantRecordSchema.parse({id,text,createdAt}));
}
