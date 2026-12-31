import { useCallback,useEffect,useRef,useState } from 'react';
import type { ApiKeyMetadata,ApiKeyIssue } from '@full-saas/contracts';
import { listApiKeys,createApiKey,revokeApiKey,type Failure } from '../auth/api';

export type ApiKeysState={kind:'loading'}|{kind:'unavailable'}|{kind:'ready';keys:ApiKeyMetadata[]};
function denied(reason:Failure){return reason==='credentials'||reason==='forbidden'}
export function useApiKeys(onDenied:()=>void){
  const [state,setState]=useState<ApiKeysState>({kind:'loading'});
  const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState<Failure|null>(null);
  const [issued,setIssued]=useState<ApiKeyIssue|null>(null);
  const generation=useRef({id:0});
  const refresh=useCallback(async()=>{
    const id=++generation.current.id;
    setState({kind:'loading'});setFailure(null);
    const result=await listApiKeys();
    if(id!==generation.current.id)return;
    if(result.ok)setState({kind:'ready',keys:result.data.keys});
    else{
      setState({kind:'unavailable'});setIssued(null);
      if(denied(result.reason))onDenied();
    }
  },[onDenied]);
  useEffect(()=>{const tracker=generation.current;void refresh();return()=>{tracker.id++}},[refresh]);
  function fail(reason:Failure){
    setFailure(reason);setIssued(null);
    if(denied(reason)){setState({kind:'unavailable'});onDenied()}
  }
  async function issue(label:string){
    const id=generation.current.id;
    setBusy(true);setFailure(null);setIssued(null);
    const result=await createApiKey({label});
    if(id!==generation.current.id)return false;
    setBusy(false);
    if(!result.ok){fail(result.reason);return false}
    // Raw token exists only in component memory until dismissed or unmounted.
    setIssued(result.data);
    setState(current=>current.kind==='ready'?{kind:'ready',keys:[result.data.key,...current.keys]}:current);
    return true;
  }
  async function revoke(id:string){
    const token=generation.current.id;
    setBusy(true);setFailure(null);setIssued(null);
    const result=await revokeApiKey({id});
    if(token!==generation.current.id)return false;
    setBusy(false);
    if(!result.ok){fail(result.reason);return false}
    setState(current=>current.kind==='ready'?{kind:'ready',keys:current.keys.map(key=>key.id===result.data.id?result.data:key)}:current);
    return true;
  }
  function dismiss(){setIssued(null)}
  return {state,busy,failure,issued,refresh,issue,revoke,dismiss};
}
