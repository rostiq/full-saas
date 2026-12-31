import { useEffect,useState } from 'react';
import type { AuthIdentity } from '@full-saas/contracts';
import { Button } from '@full-saas/ui';
import { readIdentity,signOut } from './api';
import type { AuthMessages } from './messages';

export function AuthNavigation({copy}:{copy:AuthMessages}){
  const [identity,setIdentity]=useState<AuthIdentity|null|undefined>(undefined);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  useEffect(()=>{
    let current=true;
    void readIdentity().then(result=>{if(current)setIdentity(result.ok?result.data.user:null)});
    return ()=>{current=false};
  },[]);
  async function logout(){
    setBusy(true);setError(false);
    const result=await signOut();
    if(result.ok){window.location.assign('/');return}
    setError(true);setBusy(false);
  }
  let content;
  if(identity===undefined)content=<span aria-busy="true" className="text-subtle">{copy.busy}</span>;
  else if(identity)content=<><span className="max-w-48 truncate" title={identity.name}>{copy.signedIn} {identity.name}</span>
      <Button variant="secondary" disabled={busy} onClick={()=>void logout()}>{busy?copy.busy:copy.logout}</Button>
      {error&&<span role="alert" className="text-negative">{copy.unavailable}</span>}</>;
  else content=<><a className="font-semibold text-action" href="/login">{copy.login}</a><a className="font-semibold text-action" href="/register">{copy.register}</a></>;
  return <nav aria-label={copy.navigation} className="flex max-w-full flex-wrap items-center gap-3 text-sm">{content}</nav>
}
