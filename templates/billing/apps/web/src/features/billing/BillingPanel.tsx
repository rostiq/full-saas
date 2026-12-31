import { useCallback,useEffect,useRef,useState } from 'react';
import { Button,Card,Notice,LoadingState } from '@full-saas/ui';
import type { Messages } from '../preferences/messages';
import { readBilling,createBillingCheckout } from '../auth/api';
import type { BillingStatus } from '@full-saas/contracts';

type Status={kind:'loading'}|{kind:'error'}|{kind:'ready';data:BillingStatus};
function useBilling(onDenied:()=>void){
  const [state,setState]=useState<Status>({kind:'loading'});
  const generation=useRef({id:0});
  const refresh=useCallback(async()=>{
    const id=++generation.current.id;
    const result=await readBilling();if(generation.current.id!==id)return;
    if(result.ok)setState({kind:'ready',data:result.data});
    else{setState({kind:'error'});if(result.reason==='credentials')onDenied()}
  },[onDenied]);
  useEffect(()=>{const tracker=generation.current;void refresh();return()=>{tracker.id++}},[refresh]);
  return {state,refresh};
}
function BillingReady({copy,data,refresh,onDenied}:{copy:Messages;data:BillingStatus;refresh:()=>Promise<void>;onDenied:()=>void}){
  const [busy,setBusy]=useState(false),[error,setError]=useState(false);
  const locked=useRef(false);
  async function openCheckout(){
    if(locked.current)return;
    locked.current=true;setBusy(true);setError(false);
    try{
      const result=await createBillingCheckout();
      if(result.ok)window.location.assign(result.data.url);
      else{setError(true);if(result.reason==='credentials')onDenied();else await refresh()}
    }finally{locked.current=false;setBusy(false)}
  }
  const labels={unavailable:copy.billingDisabled,none:copy.billingNone,checkout_pending:copy.billingPending,active:copy.billingActive,inactive:copy.billingInactive,conflict:copy.billingConflict,canceled:copy.billingCanceled};
  return <>
    <p className="mt-4 text-subtle">{copy.billingTestHint}</p>
    <div className="mt-4"><Notice tone={data.entitled?'positive':'neutral'}>{labels[data.state]}</Notice></div>
    <p className="mt-3">{data.entitled?copy.billingGranted:copy.billingNotGranted}</p>
    {error&&<Notice tone="negative" className="mt-3">{copy.billingFailure}</Notice>}
    <div className="mt-4 flex flex-wrap gap-2">
      {data.canCheckout&&<Button disabled={busy} onClick={()=>void openCheckout()}>{busy?copy.checking:copy.billingCheckout}</Button>}
      <Button variant="secondary" disabled={busy} onClick={()=>void refresh()}>{copy.refresh}</Button>
    </div>
  </>;
}
export function BillingPanel({copy,onDenied}:{copy:Messages;onDenied:()=>void}){
  const {state,refresh}=useBilling(onDenied);
  return <Card aria-labelledby="billing-heading">
    <h1 className="text-2xl font-bold" id="billing-heading">{copy.billing}</h1>
    {state.kind==='loading'&&<LoadingState label={copy.checking} skeleton/>}
    {state.kind==='error'&&<><Notice tone="negative">{copy.billingFailure}</Notice><Button variant="secondary" onClick={()=>void refresh()}>{copy.refresh}</Button></>}
    {state.kind==='ready'&&<BillingReady copy={copy} data={state.data} refresh={refresh} onDenied={onDenied}/>}
  </Card>;
}
