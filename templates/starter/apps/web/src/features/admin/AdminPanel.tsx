import { useCallback,useEffect,useRef,useState,type FormEvent,type ChangeEvent } from 'react';
import { Button,Card } from '@full-saas/ui';
import { accountRoles,accountStates,type AdminUser,type AdminUserPage,type AdminAccessUpdate } from '@full-saas/contracts';
import { readAdminUsers,saveAdminAccess,type Failure } from '../auth/api';
import type { AuthMessages } from '../auth/messages';
import type { Messages } from '../preferences/messages';

type Role=AdminUser['role'];
type AccountState=AdminUser['state'];
type DirectoryState={kind:'loading'}|{kind:'error';reason:Failure}|{kind:'ready';page:AdminUserPage};
const selectClass='mt-1 w-full rounded-control border border-line bg-canvas px-3 py-2 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action';
type UserProps={user:AdminUser;ownId:string;copy:Messages;authCopy:AuthMessages;onUpdated:(user:AdminUser)=>void;onFailure:(reason:Failure)=>void};
function AccountEditor({user,ownId,copy,authCopy,onUpdated,onFailure}:UserProps){
  const [role,setRole]=useState<Role>(user.role),[state,setState]=useState<AccountState>(user.state);
  const [busy,setBusy]=useState(false),[saved,setSaved]=useState(false);
  const inFlight=useRef(false),mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[]);
  const operation=useRef<AdminAccessUpdate|null>(null);
  const disabled=busy||(role===user.role&&state===user.state)||(role==='admin'&&state==='active'&&!user.emailVerified);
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
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(disabled||own||inFlight.current)return;
    inFlight.current=true;setBusy(true);setSaved(false);
    const input=operation.current??{userId:user.id,role,state,expectedRevision:user.revision,operationId:crypto.randomUUID()};
    operation.current=input;
    try{
      const reply=await saveAdminAccess(input);
      if(!mounted.current)return;
      if(!reply.ok){onFailure(reply.reason);return}
      operation.current=null;setRole(reply.data.role);setState(reply.data.state);setSaved(true);onUpdated(reply.data);
    }catch{if(mounted.current)onFailure('unavailable')}
    finally{inFlight.current=false;if(mounted.current)setBusy(false)}
  }
  function handleSubmit(event:FormEvent<HTMLFormElement>){void submit(event)}
  const roleLabel=copy.accountRole+' — '+user.email,stateLabel=copy.accountState+' — '+user.email;
  const label=user.id+'-account';
  const roleOptions=accountRoles.map(value=><option key={value} value={value}>{copy[value]}</option>);
  const stateOptions=accountStates.map(value=><option key={value} value={value}>{copy[value]}</option>);
  return <Card className="min-w-0" aria-labelledby={label}>
    <h2 id={label} className="break-words font-semibold">{user.name}</h2>
    <p className="break-all text-sm text-subtle">{user.email}</p>
    <p className="mt-2 text-sm text-subtle">{name}</p>
    {!user.emailVerified&&<p className="text-sm text-subtle">{copy.unverified}</p>}
    {!own&&<form aria-labelledby={label} onSubmit={handleSubmit} className="mt-3 grid gap-3 sm:grid-cols-2">
      <label className="min-w-0 text-sm">{copy.accountRole}<select aria-label={roleLabel} className={selectClass} value={role} onChange={changeRole} disabled={busy}>{roleOptions}</select></label>
      <label className="min-w-0 text-sm">{copy.accountState}<select aria-label={stateLabel} className={selectClass} value={state} onChange={changeState} disabled={busy}>{stateOptions}</select></label>
      <Button type="submit" disabled={disabled}>{busy?authCopy.busy:copy.save}</Button>
      {saved&&<p role="status" className="self-center text-sm text-positive">{copy.saved}</p>}
    </form>}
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
    {state.kind==='loading'&&<p role="status">{copy.adminChecking}</p>}
    {state.kind==='error'&&<Card><p role="alert" className="text-negative">{authCopy[state.reason]}</p><Button className="mt-3" variant="secondary" onClick={refresh}>{copy.refresh}</Button></Card>}
    {state.kind==='ready'&&<>
      {state.page.users.length===0&&<p className="text-subtle">{copy.noAccounts}</p>}
      {state.page.users.map(user=><AccountEditor key={user.id} user={user} ownId={ownId} copy={copy} authCopy={authCopy} onUpdated={updated} onFailure={failure}/>)}
      <div className="flex flex-wrap gap-2"><Button variant="secondary" disabled={cursor===null} onClick={first}>{copy.firstPage}</Button><Button variant="secondary" disabled={!state.page.nextCursor} onClick={next}>{copy.nextPage}</Button></div>
    </>}
  </section>;
}
