import { recoveryCompletionSchema } from '@full-saas/contracts';
export type AuthMode='login'|'register'|'forgot'|'reset';
const paths:Record<string,AuthMode>={'/login':'login','/register':'register','/forgot-password':'forgot','/reset-password':'reset'};
export type InitialAuthLocation={mode:AuthMode|null;resetToken:string|null;notice:'verified'|'verificationFailed'|null;cleanPath:string|null};

/** Recovery credentials travel only in the fragment, never in an API GET or
 * browser storage. Consume the fragment into memory and erase it before render. */
export function initialAuthLocation(url:URL):InitialAuthLocation{
  const fragment=new URLSearchParams(url.hash.slice(1));
  if(fragment.has('reset')){
    const values=fragment.getAll('reset');
    const token=values.length===1&&recoveryCompletionSchema.shape.token.safeParse(values[0]).success?values[0]??null:null;
    return {mode:'reset',resetToken:token,notice:null,cleanPath:'/reset-password'};
  }
  const status=url.searchParams.get('auth');
  const notice=url.pathname==='/'?(status==='verified'?'verified':status==='verification_failed'?'verificationFailed':null):null;
  return {mode:paths[url.pathname]??null,resetToken:null,notice,cleanPath:notice?'/':url.pathname==='/reset-password'&&url.search?'/reset-password':null};
}
