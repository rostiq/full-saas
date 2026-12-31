function replace(content:string,before:string,after:string):string{
  const first=content.indexOf(before);
  if(first<0||content.indexOf(before,first+before.length)>=0)throw Error('Storage integration anchor missing or ambiguous.');
  return content.slice(0,first)+after+content.slice(first+before.length);
}
function optionalMigration(content:string,base:string,notifications:string){
  const anchor=content.includes(notifications)?notifications:base;
  const target=anchor.includes('upgrade')?'upgrade':'db';
  return replace(content,anchor,anchor+"\n"+(target==='upgrade'?'    ':'  ')+"await migrate("+target+",['0008_private_storage.sql']);");
}
export function storageManifest(file:string,content:string):string{
  switch(file){
    case 'packages/contracts/src/index.ts':
      return content+"\nexport { storageMaxBytes,storageMaxFiles,storageNameSchema,storageIdSchema,storageFileSchema,storageListSchema,storageDeleteSchema,storageDeletedSchema } from './storage';\nexport type { StorageFile } from './storage';\n";
    case 'apps/api/src/app.ts':{
      const imported=replace(content,"import { adminRoute } from './features/admin/routes';","import { adminRoute } from './features/admin/routes';\nimport { storageRoute } from './features/storage/routes';");
      const anchor="  app.all('/api/app/profile',context=>profileRoute(context.req.raw,context.env));";
      return replace(imported,anchor,anchor+"\n  app.all('/api/app/storage',context=>storageRoute(context.req.raw,context.env));\n  app.all('/api/app/storage/upload',context=>storageRoute(context.req.raw,context.env));\n  app.all('/api/app/storage/delete',context=>storageRoute(context.req.raw,context.env));\n  app.all('/api/app/storage/file/:id',context=>storageRoute(context.req.raw,context.env));");
    }
    case 'apps/api/src/observability/request.ts':{
      const routes=replace(content,"  '/api/app/admin/access':'admin',","  '/api/app/admin/access':'admin',\n  '/api/app/storage':'storage',\n  '/api/app/storage/upload':'storage',\n  '/api/app/storage/delete':'storage',");
      return replace(routes,"  return path.startsWith('/api/auth/')?'auth':'unknown';","  if(path.startsWith('/api/app/storage/file/'))return 'storage';\n  return path.startsWith('/api/auth/')?'auth':'unknown';");
    }
    case 'apps/web/src/features/auth/api.ts':{
      const imported=replace(content,"import type { z } from 'zod';","import { storageNameSchema,storageMaxBytes,storageListSchema,storageFileSchema,storageDeleteSchema,storageDeletedSchema,type StorageFile } from '@full-saas/contracts';\nimport type { z } from 'zod';");
      const anchor="export const signOut=()=>request('/api/auth/sign-out',authLogoutResponseSchema,{});";
      return replace(imported,anchor,anchor+`
export const listStorage=()=>request('/api/app/storage',storageListSchema);
export const removeStorageFile=(id:string)=>request('/api/app/storage/delete',storageDeletedSchema,storageDeleteSchema.parse({id}));
export async function uploadStorageFile(file:File):Promise<AuthResult<StorageFile>>{
  const name=storageNameSchema.safeParse(file.name.normalize('NFC'));
  if(!name.success||file.size<1||file.size>storageMaxBytes)return {ok:false,reason:'invalid'};
  try{
    const response=await fetch('/api/app/storage/upload',{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',
      headers:{'Content-Type':'application/octet-stream','X-Full-SaaS-Filename':encodeURIComponent(name.data)},body:file,signal:AbortSignal.timeout(15000)});
    if(!response.ok)return {ok:false,reason:failure(response.status)};
    const parsed=storageFileSchema.safeParse(await response.json());
    return parsed.success?{ok:true,data:parsed.data}:{ok:false,reason:'unavailable'};
  }catch{return {ok:false,reason:'unavailable'}}
}
`);
    }
    case 'apps/web/src/features/workspace/location.ts':{
      const types=replace(content,"|'notFound';","|'storage'|'notFound';");
      const routes=replace(types,"'/app/admin':'admin'","'/app/admin':'admin','/app/storage':'storage'");
      return replace(routes,"  {path:'/app',route:'dashboard',label:'dashboard'},","  {path:'/app',route:'dashboard',label:'dashboard'},\n  {path:'/app/storage',route:'storage',label:'storage'},");
    }
    case 'apps/web/src/app/App.tsx':{
      const imported=replace(content,"import { AdminPanel } from '../features/admin/AdminPanel';","import { AdminPanel } from '../features/admin/AdminPanel';\nimport { StoragePanel } from '../features/storage/StoragePanel';");
      return replace(imported,"const content=route==='dashboard'?undefined:","const content=route==='dashboard'?undefined:route==='storage'?<StoragePanel copy={copy} onDenied={refresh}/>:");
    }
    case 'apps/web/src/features/preferences/messages.ts':{
      const en="  administration:'Users',",uk="  administration:'Користувачі',";
      return replace(replace(content,en,"  storage:'Private files',fileBytes:'bytes',chooseFile:'Choose file',storageHint:'Up to 64 KiB per file; 10 files per account.',invalidFile:'Choose a non-empty file within the size limit.',uploadFile:'Upload',downloadFile:'Download',removeFile:'Remove',removeFileTitle:'Remove this file?',removeFileDetail:'This removes your selected file. Download a copy first if needed.',storageFailure:'File operation failed. Check the file or try again.',storageFull:'Private storage is full.',noFiles:'No files yet.',\n"+en),uk,"  storage:'Приватні файли',fileBytes:'байтів',chooseFile:'Оберіть файл',storageHint:'До 64 КіБ на файл; 10 файлів на акаунт.',invalidFile:'Оберіть непорожній файл у межах ліміту.',uploadFile:'Завантажити',downloadFile:'Скачати',removeFile:'Видалити',removeFileTitle:'Видалити цей файл?',removeFileDetail:'Буде видалено обраний вами файл. За потреби спочатку скачайте копію.',storageFailure:'Не вдалося виконати операцію. Перевірте файл або повторіть спробу.',storageFull:'Приватне сховище заповнено.',noFiles:'Файлів поки немає.',\n"+uk);
    }
    case 'tests/auth-local.test.ts':{
      let result=replace(content,"import { authAdminResponseSchema,","import { proveOwnStorage,proveStorageIsolation,captureStorageSessions,proveRevokedStorage } from './storage-fixtures';\nimport { authAdminResponseSchema,");
      result=optionalMigration(result,"  await migrate(db,migrations);","  await migrate(db,['0007_notification_reads.sql']);");
      result=optionalMigration(result,"    await migrate(upgrade,migrations.slice(-1));","    await migrate(upgrade,['0007_notification_reads.sql']);");
      const summary="    const summary=await app.request(workspace(),{headers:{Cookie:sessionCookie}},env());";
      result=replace(result,summary,summary+"\n    await proveOwnStorage(app,env,sessionCookie,origin);");
      const target="    const winningInput=updates[0].ok?update:rival;";
      result=replace(result,target,target+"\n    const privateId=await proveStorageIsolation(app,env,admin,member,origin);");
      const beforeDecision="    const decisions=await Promise.all([change(admin.cookie,suspend),change(member.cookie,competing)]);";
      result=replace(result,beforeDecision,"    const storageSessions=await captureStorageSessions(db,[admin,member]);\n"+beforeDecision);
      const revoked="    expect((await list(loser.cookie)).status).toBe(401);";
      return replace(result,revoked,revoked+"\n    await proveRevokedStorage(db,loser.user,storageSessions,privateId);");
    }
    case 'tests/auth-ui.spec.ts':{
      const imported=replace(content,"import { randomUUID } from 'node:crypto';","import { randomUUID } from 'node:crypto';\nimport { readFileSync } from 'node:fs';");
      const anchor="await expect(page.getByText('Operational',{exact:true})).toHaveCount(2);";
      return replace(imported,anchor,anchor+`
  await page.goto('/app/storage');
  await expect(page.getByRole('heading',{name:'Private files'})).toBeVisible();
  await page.getByLabel('Choose file').setInputFiles({name:'fixture.txt',mimeType:'text/plain',buffer:Buffer.from('synthetic-download')});
  await page.getByRole('button',{name:'Upload',exact:true}).click();
  await expect(page.getByText('fixture.txt',{exact:true})).toBeVisible();
  const downloadPromise=page.waitForEvent('download');
  await page.getByRole('link',{name:'Download fixture.txt'}).click();
  const downloaded=await downloadPromise;
  expect(downloaded.suggestedFilename()).toBe('fixture.txt');
  expect(readFileSync(await downloaded.path(),'utf8')).toBe('synthetic-download');
  await page.getByRole('button',{name:'Remove fixture.txt'}).click();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await expect(page.getByText('fixture.txt',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Remove fixture.txt'}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Remove',exact:true}).click();
  await expect(page.getByText('No files yet.')).toBeVisible();
  await page.goto('/app');
  await expect(page.getByText('Operational',{exact:true})).toHaveCount(2);`);
    }
    case 'scripts/local-restore-proof.mjs':{
      let result=replace(content,"  last_operation_id='fixture-suspension',last_actor_user_id='fixture-admin' WHERE user_id='fixture-member';","  last_operation_id='fixture-suspension',last_actor_user_id='fixture-admin' WHERE user_id='fixture-member';\nINSERT INTO app_private_file(file_id,owner_user_id,file_name,size_bytes,content,created_at) VALUES('00000000-0000-4000-8000-000000000008','fixture-admin','synthetic.txt',4,X'01020304',1735689600000);");
      result=replace(result,'  (SELECT count(*) FROM app_access_audit) AS audit,','  (SELECT count(*) FROM app_access_audit) AS audit,\n  (SELECT count(*) FROM app_private_file) AS privateFiles,\n  (SELECT hex(content) FROM app_private_file WHERE file_id=\'00000000-0000-4000-8000-000000000008\') AS fileBytes,');
      return replace(result,'row.audit!==2','row.audit!==2||row.privateFiles!==1||row.fileBytes!==\'01020304\'');
    }
    default:return content;
  }
}
