import { useEffect,useRef,useState } from 'react';
import { Button,Notice } from '@full-saas/ui';
import { readGoogleStatus,startGoogle } from '../auth/api';
import type { AuthMessages } from '../auth/messages';

export function GoogleSignIn({copy}:{copy:AuthMessages}){
  const [enabled,setEnabled]=useState(false),[failed,setFailed]=useState(false),[busy,setBusy]=useState(false);
  const lock=useRef(false);
  useEffect(()=>{
    let current=true;
    void readGoogleStatus().then(result=>{if(current&&result.ok)setEnabled(result.data.enabled)});
    return ()=>{current=false};
  },[]);
  async function signIn(){
    if(lock.current)return;
    lock.current=true;setBusy(true);setFailed(false);
    try{
      const result=await startGoogle();
      if(!result.ok){setFailed(true);return}
      const url=new URL(result.data.url);
      if(url.origin!=='https://accounts.google.com'||url.pathname!=='/o/oauth2/v2/auth'){setFailed(true);return}
      window.location.assign(url.href);
    }catch{setFailed(true)}
    finally{lock.current=false;setBusy(false)}
  }
  if(!enabled)return null;
  return <div className="mt-5 grid gap-3">
    <Button variant="secondary" disabled={busy} onClick={()=>void signIn()}>{busy?copy.busy:copy.googleSignIn}</Button>
    {failed&&<Notice tone="negative">{copy.googleFailed}</Notice>}
  </div>;
}
