import { storageMaxFiles,storageMaxBytes,storageNameSchema,storageFileSchema,storageListSchema,storageDeletedSchema } from '@full-saas/contracts';
import { verifiedSessionPredicate,type VerifiedSession } from '../auth/authorization';
import { authReply,authFailure } from '../auth/http';

const viewer=`SELECT u.id AS user_id FROM session s JOIN "user" u ON u.id=s.userId WHERE ${verifiedSessionPredicate}`;
const identity=(session:VerifiedSession)=>[session.sessionId,session.user.id,session.user.email] as const;
type Row={id:string|null;name:string|null;size:number|null;createdAt:number|null};
const metadata='f.file_id AS id,f.file_name AS name,f.size_bytes AS size,f.created_at AS createdAt';
async function active(db:D1Database,session:VerifiedSession){
  return Boolean(await db.prepare(viewer).bind(...identity(session)).first());
}
export async function listPrivateFiles(db:D1Database,session:VerifiedSession){
  const {results}=await db.prepare(`WITH viewer AS (${viewer}) SELECT ${metadata} FROM viewer v
    LEFT JOIN app_private_file f ON f.owner_user_id=v.user_id ORDER BY f.created_at DESC,f.file_id DESC LIMIT ?`)
    .bind(...identity(session),storageMaxFiles).all<Row>();
  if(!results.length)return authFailure(401);
  return authReply(200,storageListSchema.parse({files:results.filter(row=>row.id!==null)}));
}
export async function uploadPrivateFile(db:D1Database,session:VerifiedSession,name:string,bytes:ArrayBuffer){
  const id=crypto.randomUUID(),createdAt=Date.now(),size=bytes.byteLength;
  if(!storageNameSchema.safeParse(name).success||size===0)return authFailure(400);
  if(size>storageMaxBytes)return authFailure(413);
  const result=await db.prepare(`WITH viewer AS (${viewer}) INSERT INTO app_private_file(file_id,owner_user_id,file_name,size_bytes,content,created_at)
    SELECT ?,v.user_id,?,?,?,? FROM viewer v WHERE (SELECT count(*) FROM app_private_file WHERE owner_user_id=v.user_id)<?`)
    .bind(...identity(session),id,name,size,bytes,createdAt,storageMaxFiles).run();
  if(result.meta.changes===1)return authReply(201,storageFileSchema.parse({id,name,size,createdAt}));
  return await active(db,session)?authReply(409,{error:{code:'STORAGE_LIMIT',message:'Private storage limit reached'}}):authFailure(401);
}
function filenameHeader(name:string){
  const encoded=encodeURIComponent(name).replace(/[!'()*]/gu,char=>'%'+char.charCodeAt(0).toString(16).toUpperCase());
  return "attachment; filename=\"download\"; filename*=UTF-8''"+encoded;
}
function blob(value:unknown,size:number):Uint8Array<ArrayBuffer>|null{
  if(value instanceof ArrayBuffer)return value.byteLength===size?new Uint8Array(value):null;
  if(!Array.isArray(value)||value.length!==size||value.some(byte=>typeof byte!=='number'||!Number.isInteger(byte)||byte<0||byte>255))return null;
  return Uint8Array.from(value);
}
export async function downloadPrivateFile(db:D1Database,session:VerifiedSession,id:string){
  const row=await db.prepare(`WITH viewer AS (${viewer}) SELECT ${metadata},f.content FROM viewer v
    LEFT JOIN app_private_file f ON f.owner_user_id=v.user_id AND f.file_id=?`)
    .bind(...identity(session),id).first<Row&{content:unknown}>();
  if(!row)return authFailure(401);
  if(row.id===null)return authFailure(404);
  const file=storageFileSchema.parse({id:row.id,name:row.name,size:row.size,createdAt:row.createdAt});
  const bytes=blob(row.content,file.size);
  if(!bytes||bytes.byteLength>storageMaxBytes)return authFailure(503);
  return new Response(bytes,{status:200,headers:{'Content-Type':'application/octet-stream','Content-Disposition':filenameHeader(file.name),
    'Content-Length':String(file.size),'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox"}});
}
export async function removePrivateFile(db:D1Database,session:VerifiedSession,id:string){
  const result=await db.prepare(`WITH viewer AS (${viewer}) DELETE FROM app_private_file WHERE file_id=? AND owner_user_id=(SELECT user_id FROM viewer)`)
    .bind(...identity(session),id).run();
  if(result.meta.changes===1)return authReply(200,storageDeletedSchema.parse({id,deleted:true}));
  return await active(db,session)?authFailure(404):authFailure(401);
}
