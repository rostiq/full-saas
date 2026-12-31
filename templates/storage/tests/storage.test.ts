import { describe,expect,it } from 'vitest';
import { storageNameSchema,storageMaxBytes } from '@full-saas/contracts';
import { readUpload } from '../apps/api/src/features/storage/body';

describe('private small-file upload boundary',()=>{
  it('allows only safe normalized basenames, not paths, controls or spoofed bidi values',()=>{
    for(const value of ['../x','a/b','a\\b','.', '..',' file','a\nb','a\u202eb','x'.repeat(81),'e\u0301.txt']){
      expect(storageNameSchema.safeParse(value).success).toBe(false);
    }
    expect(storageNameSchema.safeParse('файл.txt').success).toBe(true);
  });
  it('rejects encoded bodies, invalid metadata, empty or oversized streamed data',async()=>{
    const request=(body:Uint8Array<ArrayBuffer>,extra:Record<string,string>={})=>new Request('https://app.example.invalid/upload',{method:'POST',headers:{
      'Content-Type':'application/octet-stream','X-Full-SaaS-Filename':'fixture.txt',...extra},body});
    expect(await readUpload(request(new Uint8Array([1]),{'Content-Encoding':'gzip'}))).toEqual({ok:false,status:400});
    expect(await readUpload(request(new Uint8Array([1]),{'X-Full-SaaS-Filename':'%zz'}))).toEqual({ok:false,status:400});
    expect(await readUpload(request(new Uint8Array()))).toEqual({ok:false,status:400});
    expect(await readUpload(request(new Uint8Array(storageMaxBytes+1)))).toEqual({ok:false,status:413});
    const bytes=new Uint8Array([0,255,4]);
    expect(await readUpload(request(bytes))).toEqual({ok:true,data:{name:'fixture.txt',bytes:bytes.buffer}});
  });
});
