import { useCallback,useEffect,useRef,useState } from 'react';
import type { StorageFile } from '@full-saas/contracts';
import { listStorage,uploadStorageFile,removeStorageFile,type Failure } from '../auth/api';

type State={kind:'loading'|'unavailable'}|{kind:'ready';files:StorageFile[]};
function denied(reason:Failure){return reason==='credentials'||reason==='forbidden'}
export function useStorage(onDenied:()=>void){
  const [state,setState]=useState<State>({kind:'loading'});
  const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState<Failure|null>(null);
  const generation=useRef({id:0});
  const refresh=useCallback(async()=>{
    const token=++generation.current.id;
    setState({kind:'loading'});setFailure(null);
    const result=await listStorage();
    if(token!==generation.current.id)return;
    if(result.ok)setState({kind:'ready',files:result.data.files});
    else{setState({kind:'unavailable'});if(denied(result.reason))onDenied()}
  },[onDenied]);
  useEffect(()=>{const tracker=generation.current;void refresh();return()=>{tracker.id++}},[refresh]);
  async function change(run:()=>Promise<import('../auth/api').AuthResult<unknown>>){
    const token=generation.current.id;
    setBusy(true);setFailure(null);
    const result=await run();
    if(token!==generation.current.id)return false;
    setBusy(false);
    if(!result.ok){
      setFailure(result.reason);
      if(denied(result.reason)){setState({kind:'unavailable'});onDenied()}
      return false;
    }
    await refresh();return true;
  }
  function upload(file:File){return change(()=>uploadStorageFile(file))}
  function remove(id:string){return change(()=>removeStorageFile(id))}
  return {state,busy,failure,refresh,upload,remove};
}
