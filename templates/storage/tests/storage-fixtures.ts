import { expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { storageMaxBytes,storageMaxFiles,storageFileSchema,storageListSchema,type AuthIdentity } from '@full-saas/contracts';
import type { createApp } from '../apps/api/src/app';
import type { AuthBindings } from '../apps/api/src/features/auth/config';
import { listPrivateFiles,downloadPrivateFile,removePrivateFile,uploadPrivateFile } from '../apps/api/src/features/storage/store';
type App=ReturnType<typeof createApp>;
type Environment=()=>AuthBindings;
type Account={user:AuthIdentity;cookie:string};
function client(app:App,env:Environment,cookie:string,origin:string){
  const root=origin+'/api/app/storage';
  return {
    list:()=>app.request(root,{headers:{Cookie:cookie}},env()),
    upload:(name:string,bytes:Uint8Array<ArrayBuffer>,headers:Record<string,string>={})=>app.request(root+'/upload',{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/octet-stream','X-Full-SaaS-Filename':encodeURIComponent(name),...headers},body:bytes},env()),
    download:(id:string)=>app.request(root+'/file/'+id,{headers:{Cookie:cookie}},env()),
    remove:(id:string)=>app.request(root+'/delete',{method:'POST',headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({id})},env()),
  };
}
export async function proveOwnStorage(app:App,env:Environment,cookie:string,origin:string){
  const own=client(app,env,cookie,origin),anonymous=client(app,env,'',origin);
  const bytes=new Uint8Array([0,1,2,255]);
  expect((await anonymous.list()).status).toBe(401);
  expect((await anonymous.upload('fixture.txt',bytes)).status).toBe(401);
  expect((await own.upload('../escape',bytes)).status).toBe(400);
  expect((await own.upload('fixture.txt',bytes,{'Origin':'https://foreign.invalid'})).status).toBe(403);
  expect((await own.upload('fixture.txt',new Uint8Array(storageMaxBytes+1))).status).toBe(413);
  expect((await own.upload('fixture.txt',new Uint8Array())).status).toBe(400);
  expect((await own.upload('fixture.txt',bytes,{'Content-Length':'2'})).status).toBe(400);
  const upload=await own.upload('fixture-ї.txt',bytes);
  expect(upload.status).toBe(201);
  const file=storageFileSchema.parse(await upload.json());
  const listed=storageListSchema.parse(await (await own.list()).json());
  expect(listed.files).toEqual([file]);
  const opened=await own.download(file.id);
  expect(opened.status).toBe(200);
  expect(opened.headers.get('Content-Type')).toBe('application/octet-stream');
  expect(opened.headers.get('Content-Disposition')).toContain("attachment; filename=\"download\"; filename*=UTF-8''fixture-%D1%97.txt");
  expect(opened.headers.get('Cache-Control')).toBe('no-store');
  expect(new Uint8Array(await opened.arrayBuffer())).toEqual(bytes);
  expect((await own.remove(file.id)).status).toBe(200);
  expect((await own.download(file.id)).status).toBe(404);
  // Disposable synthetic quota: concurrent last-slot requests cannot both pass.
  for(let i=0;i<storageMaxFiles-1;i++)expect((await own.upload('fixture-'+i+'.txt',bytes)).status).toBe(201);
  const last=await Promise.all([own.upload('last-1.txt',bytes),own.upload('last-2.txt',bytes)]);
  expect(last.map(response=>response.status).sort()).toEqual([201,409]);
  const full=storageListSchema.parse(await (await own.list()).json());
  expect(full.files).toHaveLength(storageMaxFiles);
  const db=env().DB;
  if(!db)throw Error('Synthetic database unavailable');
  const owner=await db.prepare('SELECT owner_user_id FROM app_private_file WHERE file_id=?').bind(full.files[0]?.id).first<{owner_user_id:string}>();
  if(!owner)throw Error('Synthetic quota owner missing');
  await expect(db.prepare('INSERT INTO app_private_file(file_id,owner_user_id,file_name,size_bytes,content,created_at) VALUES(?,?,?,?,?,?)')
    .bind(randomUUID(),owner.owner_user_id,'quota-fixture.txt',1,new Uint8Array([1]).buffer,Date.now()).run()).rejects.toThrow();

  for(const file of full.files)expect((await own.remove(file.id)).status).toBe(200);
}
export async function proveStorageIsolation(app:App,env:Environment,admin:Account,member:Account,origin:string){
  const a=client(app,env,admin.cookie,origin),b=client(app,env,member.cookie,origin),bytes=new Uint8Array([7,8]);
  const first=storageFileSchema.parse(await (await a.upload('admin-private.txt',bytes)).json());
  const second=storageFileSchema.parse(await (await b.upload('member-private.txt',bytes)).json());
  expect(storageListSchema.parse(await (await a.list()).json()).files).toEqual([first]);
  expect(storageListSchema.parse(await (await b.list()).json()).files).toEqual([second]);
  expect((await a.download(second.id)).status).toBe(404);
  expect((await b.download(first.id)).status).toBe(404);
  expect((await a.remove(second.id)).status).toBe(404);
  expect((await b.remove(first.id)).status).toBe(404);
  return new Map([[admin.user.id,first.id],[member.user.id,second.id]]);
}
export async function captureStorageSessions(db:D1Database,accounts:readonly Account[]){
  const ids=new Map<string,string>();
  for(const account of accounts){
    const row=await db.prepare('SELECT id FROM session WHERE userId=? LIMIT 1').bind(account.user.id).first<{id:string}>();
    if(!row)throw Error('Missing synthetic storage session');
    ids.set(account.user.id,row.id);
  }
  return ids;
}
export async function proveRevokedStorage(db:D1Database,user:AuthIdentity,sessions:ReadonlyMap<string,string>,files:ReadonlyMap<string,string>){
  const sessionId=sessions.get(user.id),fileId=files.get(user.id);
  if(!sessionId||!fileId)throw Error('Missing synthetic storage identity or file');
  const stale={user,sessionId};
  expect((await listPrivateFiles(db,stale)).status).toBe(401);
  expect((await downloadPrivateFile(db,stale,fileId)).status).toBe(401);
  expect((await removePrivateFile(db,stale,fileId)).status).toBe(401);
  expect((await uploadPrivateFile(db,stale,'synthetic.txt',new Uint8Array([1]).buffer)).status).toBe(401);
  const retained=await db.prepare('SELECT count(*) AS n FROM app_private_file WHERE file_id=?').bind(fileId).first();
  expect(retained?.n).toBe(1);
}
