import { useCallback,useEffect,useRef,useState } from 'react';
import { healthSchema,type AuthIdentity,type Health } from '@full-saas/contracts';
import { readIdentity,readWorkspace,signOut } from './api';

export type IdentityState={kind:'loading'}|{kind:'anonymous'}|{kind:'unavailable'}|{kind:'verified';user:AuthIdentity;health:Health|null};
/** One source of client session state for navigation and protected shell. A
 * workspace read never mounts private content until server authorization succeeds. */
export function useIdentity(workspace:boolean){
  const [state,setState]=useState<IdentityState>({kind:'loading'});
  const generation=useRef({id:0});
  const refresh=useCallback(async()=>{
    const id=++generation.current.id;
    setState({kind:'loading'});
    const result=workspace?await readWorkspace():await readIdentity();
    if(generation.current.id!==id)return;
    if(!result.ok){setState({kind:result.reason==='credentials'?'anonymous':'unavailable'});return}
    const health=healthSchema.safeParse('health' in result.data?result.data.health:null);
    if(workspace&&!health.success){setState({kind:'unavailable'});return}
    setState({kind:'verified',user:result.data.user,health:health.success?health.data:null});
  },[workspace]);
  useEffect(()=>{
    const tracker=generation.current;
    void refresh();
    return ()=>{tracker.id++};
  },[refresh]);
  async function logout(){
    const id=++generation.current.id;
    setState({kind:'loading'});
    const result=await signOut();
    if(generation.current.id!==id)return;
    if(result.ok){setState({kind:'anonymous'});window.location.assign('/');return}
    setState({kind:'unavailable'});
  }
  return {state,refresh,logout};
}
