import { describe,expect,it } from 'vitest';
import { readAuthJson,readJsonBytes } from '../apps/api/src/features/auth/http';

const url='http://127.0.0.1:5173/api/auth/example';
const request=(body:BodyInit,headers:Record<string,string>={})=>new Request(url,{method:'POST',body,headers:{'Content-Type':'application/json',...headers}});
describe('bounded exact JSON body bytes',()=>{
  it('preserves raw whitespace and Unicode bytes for a signature while the auth reader parses the original JSON',async()=>{
    const raw=' { "name": "Тест" }\n',bytes=new TextEncoder().encode(raw);
    expect(await readJsonBytes(request(raw))).toEqual({ok:true,bytes});
    expect(await readAuthJson(request(raw))).toEqual({ok:true,body:{name:'Тест'}});
  });
  it('denies oversized or inconsistent length, encoding, malformed JSON and invalid UTF-8',async()=>{
    expect(await readJsonBytes(request('12345'),4)).toEqual({ok:false,status:413});
    expect(await readJsonBytes(request('{}',{'Content-Length':'9'}),4)).toEqual({ok:false,status:413});
    expect(await readJsonBytes(request('{}',{'Content-Length':'3'}))).toEqual({ok:false,status:400});
    expect(await readJsonBytes(request('{}',{'Content-Encoding':'gzip'}))).toEqual({ok:false,status:400});
    expect(await readJsonBytes(request('{}',{'Content-Type':'text/plain'}))).toEqual({ok:false,status:400});
    expect(await readAuthJson(request('{'))).toEqual({ok:false,status:400});
    expect(await readAuthJson(request(new Uint8Array([0xc3,0x28])))).toEqual({ok:false,status:400});
  });
});
