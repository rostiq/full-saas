import { useEffect,useRef,useState,type FormEvent } from 'react';
import { Button,Card,ErrorState,LoadingState,EmptyState,Notice,TextField } from '@full-saas/ui';
import { tenantNameSchema,tenantRecordTextSchema,type TenantSummary,type TenantRecords } from '@full-saas/contracts';
import type { Messages } from '../preferences/messages';
import { readTenants,createTenant,readTenantRecords,createTenantRecord } from '../auth/api';

type Load<T>={kind:'loading'}|{kind:'error'}|{kind:'ready';data:T};
function useTenants(version:number){
  const [state,setState]=useState<Load<TenantSummary[]>>({kind:'loading'});
  useEffect(()=>{
    let current=true;
    void readTenants().then(result=>{if(current)setState(result.ok?{kind:'ready',data:result.data.tenants}:{kind:'error'})});
    return ()=>{current=false};
  },[version]);
  return state;
}
function TenantCreate({copy,onCreated}:{copy:Messages;onCreated:(tenant:TenantSummary)=>void}){
  const [error,setError]=useState(false),[busy,setBusy]=useState(false);
  const lock=useRef(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(lock.current)return;
    const form=event.currentTarget,raw=new FormData(form).get('name');
    const parsed=tenantNameSchema.safeParse(typeof raw==='string'?raw.trim().normalize('NFC'):raw);
    if(!parsed.success){setError(true);return}
    lock.current=true;setBusy(true);setError(false);
    try{
      const result=await createTenant({name:parsed.data});
      if(result.ok){form.reset();onCreated(result.data)}else setError(true);
    }finally{lock.current=false;setBusy(false)}
  }
  return <form className="mt-4 grid gap-3" onSubmit={event=>void submit(event)}>
    <TextField id="tenant-name" name="name" label={copy.tenantName} required maxLength={80}/>
    {error&&<Notice tone="negative">{copy.tenantFailed}</Notice>}
    <Button type="submit" disabled={busy}>{copy.tenantCreate}</Button>
  </form>;
}
function RecordCreate({tenantId,copy,onCreated}:{tenantId:string;copy:Messages;onCreated:()=>void}){
  const [error,setError]=useState(false),[busy,setBusy]=useState(false);
  const lock=useRef(false);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(lock.current)return;
    const form=event.currentTarget,raw=new FormData(form).get('text');
    const parsed=tenantRecordTextSchema.safeParse(typeof raw==='string'?raw.trim().normalize('NFC'):raw);
    if(!parsed.success){setError(true);return}
    lock.current=true;setBusy(true);setError(false);
    try{
      const result=await createTenantRecord({tenantId,text:parsed.data});
      if(result.ok){form.reset();onCreated()}else setError(true);
    }finally{lock.current=false;setBusy(false)}
  }
  return <form className="mt-4 grid gap-3" onSubmit={event=>void submit(event)}>
    <TextField id="tenant-record" name="text" label={copy.tenantNote} required maxLength={500}/>
    {error&&<Notice tone="negative">{copy.tenantFailed}</Notice>}
    <Button type="submit" disabled={busy}>{copy.tenantAddNote}</Button>
  </form>;
}
function TenantWorkspace({tenantId,copy,locale}:{tenantId:string;copy:Messages;locale:string}){
  const [state,setState]=useState<Load<TenantRecords>>({kind:'loading'}),[version,setVersion]=useState(0);
  useEffect(()=>{
    let current=true;
    void readTenantRecords(tenantId).then(result=>{
      if(current)setState(result.ok&&result.data.tenant.id===tenantId?{kind:'ready',data:result.data}:{kind:'error'});
    });
    return ()=>{current=false};
  },[tenantId,version]);
  function refresh(){setState({kind:'loading'});setVersion(v=>v+1)}
  if(state.kind==='loading')return <LoadingState label={copy.checking}/>;
  if(state.kind==='error')return <ErrorState message={copy.tenantFailed} retryLabel={copy.refresh} onRetry={refresh}/>;
  const date=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short'});
  const rows=state.data.records.map(record=>({id:record.id,text:record.text,date:date.format(record.createdAt)}));
  return <Card>
    <h2 className="text-xl font-semibold">{state.data.tenant.name}</h2>
    <p className="mt-2 text-sm text-subtle">{state.data.tenant.role==='owner'?copy.tenantOwner:copy.tenantMember}</p>
    <RecordCreate tenantId={tenantId} copy={copy} onCreated={refresh}/>
    {rows.length===0?<EmptyState>{copy.tenantEmptyNotes}</EmptyState>:<ul className="mt-5 grid gap-3">
      {rows.map(row=><li className="rounded-control border border-line p-3 break-words" key={row.id}><p>{row.text}</p><p className="mt-1 text-xs text-subtle">{row.date}</p></li>)}
    </ul>}
  </Card>;
}
export function TenantsPanel({copy,locale}:{copy:Messages;locale:string}){
  const [version,setVersion]=useState(0),[selected,setSelected]=useState<string|null>(null);
  const state=useTenants(version);
  function refresh(){setVersion(v=>v+1)}
  function created(tenant:TenantSummary){setSelected(tenant.id);refresh()}
  if(state.kind==='loading')return <LoadingState label={copy.checking}/>;
  if(state.kind==='error')return <ErrorState message={copy.tenantFailed} retryLabel={copy.refresh} onRetry={refresh}/>;
  const active=state.data.find(tenant=>tenant.id===selected);
  return <div className="grid gap-5">
    <Card>
      <h1 className="text-2xl font-bold">{copy.tenants}</h1>
      <p className="mt-2 text-sm text-subtle">{copy.tenantHint}</p>
      <TenantCreate copy={copy} onCreated={created}/>
      {state.data.length===0?<EmptyState>{copy.tenantEmpty}</EmptyState>:<div className="mt-5 grid gap-2">
        <label htmlFor="selected-tenant">{copy.tenantSelect}</label>
        <select id="selected-tenant" className="w-full rounded-control border border-line bg-surface p-2" value={active?.id??''} onChange={event=>setSelected(event.target.value||null)}>
          <option value="">{copy.tenantSelect}</option>
          {state.data.map(tenant=><option key={tenant.id} value={tenant.id}>{tenant.name}</option>)}
        </select>
      </div>}
    </Card>
    {active&&<TenantWorkspace key={active.id} tenantId={active.id} copy={copy} locale={locale}/>}
  </div>;
}
