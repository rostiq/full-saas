import { createHash,generateKeyPairSync,randomBytes,randomUUID,sign } from 'node:crypto';
import { expect,vi } from 'vitest';
import type { createApp } from '../apps/api/src/app';
import type { AuthBindings } from '../apps/api/src/features/auth/config';

const clientId='1234567890-syntheticclient.apps.googleusercontent.com';
const clientSecret='synthetic-local-secret-'+randomBytes(24).toString('base64url');
const googleOrigin='https://accounts.google.com';
const testEmail='google-synthetic@example.invalid';
const subject='synthetic-google-subject';
const jwtKey=generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...jwtKey.publicKey.export({format:'jwk'}),kid:'synthetic-key',alg:'RS256',use:'sig'};
const b64=(value:unknown)=>Buffer.from(JSON.stringify(value)).toString('base64url');
type Claims=Record<string,unknown>;
function jwt(claims:Claims){
  const data=b64({alg:'RS256',kid:jwk.kid,typ:'JWT'})+'.'+b64(claims);
  return data+'.'+sign('RSA-SHA256',Buffer.from(data),jwtKey.privateKey).toString('base64url');
}
type Delivery={claims:Claims;challenge:string;missing?:boolean;invalidSignature?:boolean};
type App=ReturnType<typeof createApp>;
type Barrier=(db:D1Database)=>{racingDb:D1Database;barrier:Promise<void>;resume:()=>void};
function cookie(response:Response,key:string){
  return response.headers.getSetCookie().find(value=>value.includes(key+'='))?.split(';')[0]??'';
}
function mockGoogle(codes:Map<string,Delivery>,origin:string){
  const actualFetch=globalThis.fetch;
  vi.stubGlobal('fetch',async(input:RequestInfo|URL,init?:RequestInit)=>{
    const request=new Request(input,init),url=new URL(request.url);
    if(url.href===googleOrigin+'/.well-known/openid-configuration')return Response.json({
      issuer:googleOrigin,authorization_endpoint:googleOrigin+'/o/oauth2/v2/auth',token_endpoint:'https://oauth2.googleapis.com/token',
      jwks_uri:'https://www.googleapis.com/oauth2/v3/certs',userinfo_endpoint:'https://openidconnect.googleapis.com/v1/userinfo',
      id_token_signing_alg_values_supported:['RS256'],response_types_supported:['code'],subject_types_supported:['public'],
    });
    if(url.href==='https://www.googleapis.com/oauth2/v3/certs')return Response.json({keys:[jwk]});
    if(url.href==='https://oauth2.googleapis.com/token'){
      const params=new URLSearchParams(await request.text()),code=params.get('code')??'',delivery=codes.get(code);
      if(!delivery)return Response.json({error:'invalid_grant'},{status:400});
      codes.delete(code);
      expect(params.get('client_id')).toBe(clientId);expect(params.get('client_secret')).toBe(clientSecret);
      expect(params.get('redirect_uri')).toBe(origin+'/api/auth/callback/google');
      expect(createHash('sha256').update(params.get('code_verifier')??'').digest('base64url')).toBe(delivery.challenge);
      const token=jwt(delivery.claims);
      const parts=token.split('.');
      if(delivery.invalidSignature&&parts[2])parts[2]=(parts[2].startsWith('A')?'B':'A')+parts[2].slice(1);
      return Response.json({access_token:'synthetic-access-never-stored',refresh_token:'synthetic-refresh-never-stored',
        ...delivery.missing?{}:{id_token:parts.join('.')},
        token_type:'Bearer',expires_in:3600,scope:'openid email profile'});
    }
    if(['127.0.0.1','localhost','[::1]'].includes(url.hostname))return actualFetch(request);
    throw Error('Unexpected nonlocal fetch in synthetic provider test');
  });
}
export async function proveGoogle(app:App,env:()=>AuthBindings,origin:string,existingEmail:string,pause:Barrier){
  const bindings=()=>({...env(),FULL_SAAS_GOOGLE_ENABLED:'true',FULL_SAAS_GOOGLE_CLIENT_ID:clientId,FULL_SAAS_GOOGLE_CLIENT_SECRET:clientSecret});
  const start=(b:AuthBindings=bindings(),body:unknown={})=>app.request(origin+'/api/auth/google/start',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)},b);
  const codes=new Map<string,Delivery>();
  mockGoogle(codes,origin);
  try{
    expect((await start(env())).status).toBe(404);
    expect(await (await app.request(origin+'/api/auth/google/status',{},env())).json()).toEqual({enabled:false});
    expect(await (await app.request(origin+'/api/auth/google/status',{},bindings())).json()).toEqual({enabled:true});
    expect((await start(bindings(),{idToken:'not accepted'})).status).toBe(400);
    expect((await app.request(origin+'/api/auth/sign-in/social',{method:'POST'},bindings())).status).toBe(404);
    async function begin(overrides:Claims={},missing=false,invalidSignature=false){
      await env().DB!.prepare('DELETE FROM "rateLimit"').run();
      const response=await start();
      expect(response.status).toBe(200);
      const {url}=await response.json() as {url:string};
      const target=new URL(url);
      expect(target.origin).toBe(googleOrigin);
      const state=target.searchParams.get('state')??'',nonce=target.searchParams.get('nonce')??'';
      expect(state.length).toBeGreaterThan(15);expect(nonce.length).toBeGreaterThan(15);
      expect(target.searchParams.get('code_challenge_method')).toBe('S256');
      const code=randomUUID(),now=Math.floor(Date.now()/1000);
      codes.set(code,{challenge:target.searchParams.get('code_challenge')??'',missing,invalidSignature,claims:{
        sub:subject,email:testEmail,email_verified:true,iss:googleOrigin,aud:clientId,iat:now,exp:now+300,name:'Synthetic Google',nonce,...overrides}});
      const stateCookie=cookie(response,'better-auth.state');
      expect(stateCookie).not.toBe('');
      const callbackURL=origin+'/api/auth/callback/google?'+new URLSearchParams({code,state});
      return {callbackURL,stateCookie};
    }
    const callback=(flow:Awaited<ReturnType<typeof begin>>,db?:D1Database)=>app.request(flow.callbackURL,{headers:{Cookie:flow.stateCookie}},db?{...bindings(),DB:db}:bindings());
    const first=await begin();
    const login=await callback(first);
    expect(login.status).toBe(303);expect(login.headers.get('location')).toBe('/app');
    expect(login.headers.getSetCookie().join(';')).not.toContain('synthetic-access-never-stored');
    expect(login.headers.getSetCookie().join(';')).not.toContain('synthetic-refresh-never-stored');
    const sessionCookie=cookie(login,'better-auth.session_token');
    expect(sessionCookie).not.toBe('');
    const verified=await app.request(origin+'/api/auth/session',{headers:{Cookie:sessionCookie}},bindings());
    expect(verified.status).toBe(200);
    const user=(await verified.json() as {user:{id:string;email:string}}).user;expect(user.email).toBe(testEmail);
    const db=env().DB!;
    expect(await db.prepare('SELECT accountId,accessToken,refreshToken,idToken,password FROM account WHERE userId=? AND providerId=?').bind(user.id,'google').first())
      .toEqual({accountId:subject,accessToken:null,refreshToken:null,idToken:null,password:null});
    expect((await db.prepare('SELECT google_subject AS subject,google_revision AS revision FROM session WHERE userId=?').bind(user.id).first())).toEqual({subject,revision:0});
    await expect(db.prepare("UPDATE account SET accessToken='synthetic-invalid' WHERE userId=? AND providerId='google'").bind(user.id).run()).rejects.toThrow();
    await expect(db.prepare("DELETE FROM account WHERE userId=? AND providerId='google'").bind(user.id).run()).rejects.toThrow();
    const timestamp=new Date().toISOString(),expiry=new Date(Date.now()+60_000).toISOString();
    await expect(db.prepare('INSERT INTO session(id,expiresAt,token,createdAt,updatedAt,userId) VALUES(?,?,?,?,?,?)')
      .bind(randomUUID(),expiry,randomUUID(),timestamp,timestamp,user.id).run()).rejects.toThrow();
    expect((await callback(first)).headers.get('location')).toBe('/?auth=google_failed');
    for(const overrides of [{nonce:'unbound-nonce-xxxxxxxxxxxxxx'},{aud:'foreign'},{iss:'https://foreign.invalid'},{email_verified:false},{sub:'other-sub',email:existingEmail},{sub:'other-sub',email:testEmail},{email:'changed-google@example.invalid'},{exp:Math.floor(Date.now()/1000)-10},{azp:'foreign-client'}]){
      const failure=await callback(await begin(overrides));
      expect(failure.headers.get('location')).toBe('/?auth=google_failed');expect(cookie(failure,'better-auth.session_token')).toBe('');
    }
    expect((await callback(await begin({},true))).headers.get('location')).toBe('/?auth=google_failed');
    expect((await callback(await begin({},false,true))).headers.get('location')).toBe('/?auth=google_failed');
    const signup=await app.request(origin+'/api/auth/sign-up/email',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({name:'Synthetic collision',email:testEmail,password:'synthetic-password-123'})},bindings());
    expect([202,401]).toContain(signup.status);
    expect((await db.prepare('SELECT count(*) AS n FROM account WHERE userId=?').bind(user.id).first())?.n).toBe(1);
    const recovery=await app.request(origin+'/api/auth/request-password-reset',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:testEmail})},bindings());
    expect(recovery.status).toBe(202);
    expect((await db.prepare('SELECT count(*) AS n FROM auth_recovery_grant WHERE user_id=?').bind(user.id).first())?.n).toBe(0);
    const returning=await callback(await begin({name:'Different upstream name'}));
    expect(returning.headers.get('location')).toBe('/app');
    expect((await db.prepare('SELECT name FROM "user" WHERE id=?').bind(user.id).first())?.name).toBe('Synthetic Google');
    const wrong=await begin();
    expect((await callback({...wrong,stateCookie:'better-auth.state=invalid'})).headers.get('location')).toBe('/?auth=google_failed');
    expect((await db.prepare('SELECT count(*) AS n FROM account WHERE providerId=?').bind('google').first())?.n).toBe(1);
    const admin=await db.prepare("SELECT user_id AS id FROM app_account_access WHERE role='admin' AND state='active'").first<{id:string}>();
    if(!admin)throw Error('Synthetic administrator missing');
    const race=await begin(),{racingDb,barrier,resume}=pause(db);
    const pending=callback(race,racingDb);
    try{
      await Promise.race([barrier,pending.then(()=>{throw Error('Google callback did not reach session insertion')})]);
      const transition=async(state:string,revision:number)=>db.prepare("UPDATE app_account_access SET state=?,revision=?,last_operation_id=?,last_actor_user_id=? WHERE user_id=?")
        .bind(state,revision,randomUUID(),admin.id,user.id).run();
      await transition('suspended',1);await transition('active',2);
    }finally{resume()}
    expect((await pending).headers.get('location')).toBe('/?auth=google_failed');
    expect((await db.prepare('SELECT count(*) AS n FROM session WHERE userId=?').bind(user.id).first())?.n).toBe(0);
    expect((await callback(await begin())).headers.get('location')).toBe('/app');
    const concurrent=await begin();
    const outcomes=await Promise.all([callback(concurrent),callback(concurrent)]);
    expect(outcomes.map(r=>r.headers.get('location')).sort()).toEqual(['/?auth=google_failed','/app']);
    expect((await db.prepare('SELECT count(*) AS n FROM account WHERE providerId=?').bind('google').first())?.n).toBe(1);
  }finally{vi.unstubAllGlobals()}
}
