import { useCallback,useEffect,useRef,useState,type FormEvent,type ChangeEvent } from 'react';
import { Button,Card,Select,Notice,ConfirmDialog,LoadingState,ErrorState,EmptyState } from '@full-saas/ui';
import { accountRoles,accountStates,type AdminUser,type AdminUserPage,type AdminAccessUpdate } from '@full-saas/contracts';
import { readAdminUsers,saveAdminAccess,type Failure } from '../auth/api';
import type { AuthMessages } from '../auth/messages';
import type { Messages } from '../preferences/messages';

type Role=AdminUser['role'];
type AccountState=AdminUser['state'];
type DirectoryState={kind:'loading'}|{kind:'error';reason:Failure}|{kind:'ready';page:AdminUserPage};
type UserProps={user:AdminUser;ownId:string;copy:Messages;authCopy:AuthMessages;onUpdated:(user:AdminUser)=>void;onFailure:(reason:Failure)=>void};
function accessChangeDisabled(busy:boolean,user:AdminUser,role:Role,state:AccountState){
  return busy||(role===user.role&&state===user.state)||(role==='admin'&&state==='active'&&!user.emailVerified);
}
function isDestructive(user:AdminUser,role:Role,state:AccountState){return state==='suspended'||(user.role==='admin'&&role==='member')}
function AccountEditor({user,ownId,copy,authCopy,onUpdated,onFailure}:UserProps){
  const [role,setRole]=useState<Role>(user.role),[state,setState]=useState<AccountState>(user.state);
  const [busy,setBusy]=useState(false),[saved,setSaved]=useState(false),[confirm,setConfirm]=useState(false);
  const roleInput=useRef<HTMLSelectElement>(null),saveButton=useRef<HTMLButtonElement>(null);
  const inFlight=useRef(false),mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[]);
  const operation=useRef<AdminAccessUpdate|null>(null);
  const disabled=accessChangeDisabled(busy,user,role,state);
  const own=user.id===ownId;
  const name=own?copy.selfAccount:copy[user.role]+' · '+copy[user.state];
  function changeRole(event:ChangeEvent<HTMLSelectElement>){
    const value=accountRoles.find(item=>item===event.target.value);
    if(value){setRole(value);operation.current=null;setSaved(false)}
  }
  function changeState(event:ChangeEvent<HTMLSelectElement>){
    const value=accountStates.find(item=>item===event.target.value);
    if(value){setState(value);operation.current=null;setSaved(false)}
  }
  function requestConfirmation(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!disabled&&!own&&!inFlight.current)setConfirm(true);
  }
  function dismissConfirmation(){if(!inFlight.current)setConfirm(false)}
  async function submit(){
    if(!confirm||disabled||own||inFlight.current)return;
    inFlight.current=true;setBusy(true);setSaved(false);
    const input=operation.current??{userId:user.id,role,state,expectedRevision:user.revision,operationId:crypto.randomUUID()};
    operation.current=input;
    try{
      const reply=await saveAdminAccess(input);
      if(!mounted.current)return;
      if(!reply.ok){onFailure(reply.reason);return}
      operation.current=null;setRole(reply.data.role);setState(reply.data.state);setSaved(true);onUpdated(reply.data);
    }catch{if(mounted.current)onFailure('unavailable')}
    finally{inFlight.current=false;if(mounted.current){setBusy(false);setConfirm(false)}}
  }
  function confirmChange(){void submit()}
  const proposed=copy.confirmAccessDetail+' '+user.name+' — '+copy[role]+' · '+copy[state];
  const destructive=isDestructive(user,role,state);
  const roleLabel=copy.accountRole+' — '+user.email,stateLabel=copy.accountState+' — '+user.email;
  const label=user.id+'-account';
  const roleOptions=accountRoles.map(value=><option key={value} value={value}>{copy[value]}</option>);
  const stateOptions=accountStates.map(value=><option key={value} value={value}>{copy[value]}</option>);
  return <Card className="min-w-0" aria-labelledby={label}>
    <h2 id={label} className="break-words font-semibold">{user.name}</h2>
    <p className="break-all text-sm text-subtle">{user.email}</p>
    <p className="mt-2 text-sm text-subtle">{name}</p>
    {!user.emailVerified&&<p className="text-sm text-subtle">{copy.unverified}</p>}
    {!own&&<form aria-labelledby={label} onSubmit={requestConfirmation} className="mt-3 grid gap-3 sm:grid-cols-2">
      <label className="min-w-0 text-sm">{copy.accountRole}<Select ref={roleInput} aria-label={roleLabel} className="w-full mt-1" value={role} onChange={changeRole} disabled={busy}>{roleOptions}</Select></label>
      <label className="min-w-0 text-sm">{copy.accountState}<Select aria-label={stateLabel} className="w-full mt-1" value={state} onChange={changeState} disabled={busy}>{stateOptions}</Select></label>
      <Button ref={saveButton} type="submit" disabled={disabled}>{busy?authCopy.busy:copy.save}</Button>
      {saved&&<Notice tone="positive" className="self-center text-sm">{copy.saved}</Notice>}
    </form>}
    {!own&&<ConfirmDialog open={confirm} busy={busy} title={copy.confirmAccess} description={proposed} destructive={destructive}
      closeLabel={copy.closeDialog} confirmLabel={busy?authCopy.busy:copy.confirm} cancelLabel={copy.cancel} onDismiss={dismissConfirmation} onConfirm={confirmChange} fallbackFocus={roleInput} returnFocus={saveButton}/>}
  </Card>;
}
interface Props{ownId:string;copy:Messages;authCopy:AuthMessages;onDenied:()=>void}
export function AdminPanel({ownId,copy,authCopy,onDenied}:Props){
  const [state,setState]=useState<DirectoryState>({kind:'loading'});
  const [cursor,setCursor]=useState<string|null>(null);
  const generation=useRef({id:0});
  const load=useCallback(async()=>{
    const id=++generation.current.id;setState({kind:'loading'});
    const reply=await readAdminUsers(cursor);if(id!==generation.current.id)return;
    if(reply.ok)setState({kind:'ready',page:reply.data});
    else{setState({kind:'error',reason:reply.reason});if(reply.reason==='credentials'||reply.reason==='forbidden')onDenied()}
  },[cursor,onDenied]);
  useEffect(()=>{const tracker=generation.current;void load();return ()=>{tracker.id++}},[load]);
  function failure(reason:Failure){
    generation.current.id++;setState({kind:'error',reason});
    if(reason==='credentials'||reason==='forbidden')onDenied();
  }
  function updated(user:AdminUser){
    setState(current=>current.kind==='ready'?{kind:'ready',page:{...current.page,users:current.page.users.map(entry=>entry.id===user.id?user:entry)}}:current);
  }
  function refresh(){void load()}
  function first(){setCursor(null)}
  function next(){if(state.kind==='ready')setCursor(state.page.nextCursor)}
  return <section className="grid gap-4 min-w-0" aria-labelledby="admin-heading">
    <h1 id="admin-heading" className="text-2xl font-bold">{copy.administrationTitle}</h1>
    {state.kind==='loading'&&<LoadingState label={copy.adminChecking} skeleton/>}
    {state.kind==='error'&&<ErrorState message={authCopy[state.reason]} retryLabel={copy.refresh} onRetry={refresh}/>}
    {state.kind==='ready'&&<>
      {state.page.users.length===0&&<EmptyState>{copy.noAccounts}</EmptyState>}
      {state.page.users.map(user=><AccountEditor key={user.id} user={user} ownId={ownId} copy={copy} authCopy={authCopy} onUpdated={updated} onFailure={failure}/>)}
      <div className="flex flex-wrap gap-2"><Button variant="secondary" disabled={cursor===null} onClick={first}>{copy.firstPage}</Button><Button variant="secondary" disabled={!state.page.nextCursor} onClick={next}>{copy.nextPage}</Button></div>
    </>}
  </section>;
}
