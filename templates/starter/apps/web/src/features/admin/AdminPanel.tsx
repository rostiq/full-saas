import { useCallback,useEffect,useRef,useState,type FormEvent,type ChangeEvent } from 'react';
import { Button,Card,Select,Notice,ConfirmDialog,LoadingState,ErrorState,EmptyState } from '@full-saas/ui';
import { accountRoles,accountStates,defaultDirectoryQuery,adminDirectoryQuerySchema,type AdminDirectoryQuery,type AdminUser,type AdminUserPage,type AdminAccessUpdate } from '@full-saas/contracts';
import { queryAdminUsers,saveAdminAccess,type Failure } from '../auth/api';
import type { AuthMessages } from '../auth/messages';
import type { Messages } from '../preferences/messages';
import { DirectoryFilters,DirectoryTable,DirectoryPagination,type DirectoryFiltersInput } from './DirectoryControls';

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
  const [busy,setBusy]=useState(false),[confirm,setConfirm]=useState(false);
  const roleInput=useRef<HTMLSelectElement>(null),saveButton=useRef<HTMLButtonElement>(null);
  const inFlight=useRef(false),mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[]);
  const operation=useRef<AdminAccessUpdate|null>(null);
  const disabled=accessChangeDisabled(busy,user,role,state);
  const own=user.id===ownId;
  const name=own?copy.selfAccount:copy[user.role]+' · '+copy[user.state];
  function changeRole(event:ChangeEvent<HTMLSelectElement>){
    const value=accountRoles.find(item=>item===event.target.value);
    if(value){setRole(value);operation.current=null}
  }
  function changeState(event:ChangeEvent<HTMLSelectElement>){
    const value=accountStates.find(item=>item===event.target.value);
    if(value){setState(value);operation.current=null}
  }
  function requestConfirmation(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!disabled&&!own&&!inFlight.current)setConfirm(true);
  }
  function dismissConfirmation(){if(!inFlight.current)setConfirm(false)}
  async function submit(){
    if(!confirm||disabled||own||inFlight.current)return;
    inFlight.current=true;setBusy(true);
    const input=operation.current??{userId:user.id,role,state,expectedRevision:user.revision,operationId:crypto.randomUUID()};
    operation.current=input;
    try{
      const reply=await saveAdminAccess(input);
      if(!mounted.current)return;
      if(!reply.ok){onFailure(reply.reason);return}
      operation.current=null;setRole(reply.data.role);setState(reply.data.state);onUpdated(reply.data);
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
    </form>}
    {!own&&<ConfirmDialog open={confirm} busy={busy} title={copy.confirmAccess} description={proposed} destructive={destructive}
      closeLabel={copy.closeDialog} confirmLabel={busy?authCopy.busy:copy.confirm} cancelLabel={copy.cancel} onDismiss={dismissConfirmation} onConfirm={confirmChange} fallbackFocus={roleInput} returnFocus={saveButton}/>}
  </Card>;
}
interface Props{ownId:string;copy:Messages;authCopy:AuthMessages;onDenied:()=>void}
export function AdminPanel({ownId,copy,authCopy,onDenied}:Props){
  const [state,setState]=useState<DirectoryState>({kind:'loading'});
  const [query,setQuery]=useState<AdminDirectoryQuery>(defaultDirectoryQuery);
  const [history,setHistory]=useState<Array<string|null>>([]);
  const [selectedId,setSelectedId]=useState<string|null>(null),[saved,setSaved]=useState(false);
  const generation=useRef({id:0});
  const heading=useRef<HTMLHeadingElement>(null),editor=useRef<HTMLElement>(null),previousFocus=useRef<HTMLElement|null>(null);
  const load=useCallback(async()=>{
    const id=++generation.current.id;setState({kind:'loading'});setSelectedId(null);
    const reply=await queryAdminUsers(query);if(id!==generation.current.id)return;
    if(reply.ok)setState({kind:'ready',page:reply.data});
    else{setState({kind:'error',reason:reply.reason});setSaved(false);if(reply.reason==='credentials'||reply.reason==='forbidden')onDenied()}
  },[query,onDenied]);
  useEffect(()=>{const tracker=generation.current;void load();return ()=>{tracker.id++}},[load]);
  useEffect(()=>{if(selectedId)editor.current?.focus()},[selectedId]);
  useEffect(()=>{if(saved&&state.kind==='ready')heading.current?.focus()},[saved,state.kind]);
  function failure(reason:Failure){
    generation.current.id++;setState({kind:'error',reason});setSelectedId(null);setSaved(false);
    if(reason==='credentials'||reason==='forbidden')onDenied();
  }
  function resetQuery(input:AdminDirectoryQuery){
    setHistory([]);setSelectedId(null);setQuery({...input,cursor:null});
  }
  function updated(){setSaved(true);resetQuery(query)}
  function refresh(){if(state.kind==='error'&&state.reason==='conflict')resetQuery(query);else void load()}
  function apply(filters:DirectoryFiltersInput){
    const parsed=adminDirectoryQuerySchema.safeParse({...query,...filters,cursor:null});
    if(!parsed.success){failure('invalid');return}
    setSaved(false);resetQuery(parsed.data);
  }
  function sortBy(sort:AdminDirectoryQuery['sort']){
    const direction=query.sort===sort&&query.direction==='asc'?'desc':'asc';
    setSaved(false);resetQuery({...query,sort,direction});
  }
  function first(){setSaved(false);resetQuery(query)}
  function previous(){
    if(history.length===0)return;
    setSaved(false);setQuery({...query,cursor:history.at(-1)??null});setHistory(history.slice(0,-1));
  }
  function next(){
    if(state.kind!=='ready'||!state.page.nextCursor)return;
    setSaved(false);setHistory([...history,query.cursor]);setQuery({...query,cursor:state.page.nextCursor});
  }
  function select(id:string){
    previousFocus.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
    setSaved(false);setSelectedId(id);
  }
  function closeEditor(){setSelectedId(null);previousFocus.current?.focus()}
  const selected=state.kind==='ready'?state.page.users.find(user=>user.id===selectedId):undefined;
  const ready=state.kind==='ready';
  const canNext=ready&&state.page.nextCursor!==null;
  const pageNumber=history.length+1,canPrevious=ready&&history.length>0;
  const editorLabel=selected?copy.manage+' — '+selected.email:undefined;
  return <section className="grid gap-4 min-w-0" aria-labelledby="admin-heading">
    <h1 ref={heading} tabIndex={-1} id="admin-heading" className="text-2xl font-bold">{copy.administrationTitle}</h1>
    <a className="justify-self-start rounded-control px-2 py-3 font-semibold text-action" href="/app/admin/audit">{copy.audit}</a>
    <Card><DirectoryFilters copy={copy} onApply={apply}/></Card>
    {state.kind==='loading'&&<LoadingState label={copy.adminChecking} skeleton/>}
    {state.kind==='error'&&<ErrorState message={authCopy[state.reason]} retryLabel={copy.refresh} onRetry={refresh}/>}
    {ready&&<>
      {saved&&<Notice tone="positive">{copy.saved}</Notice>}
      {state.page.users.length===0?<EmptyState>{copy.noAccounts}</EmptyState>:<DirectoryTable rows={state.page.users} query={query} ownId={ownId} copy={copy} authCopy={authCopy} onSort={sortBy} onSelect={select}/>}
    </>}
    <DirectoryPagination copy={copy} page={pageNumber} canNext={canNext} canPrevious={canPrevious} onFirst={first} onPrevious={previous} onNext={next}/>
    {selected&&<section ref={editor} tabIndex={-1} aria-label={editorLabel} className="grid gap-2">
      <Button className="justify-self-start" variant="secondary" onClick={closeEditor}>{copy.closeEditor}</Button>
      <AccountEditor key={selected.id} user={selected} ownId={ownId} copy={copy} authCopy={authCopy} onUpdated={updated} onFailure={failure}/>
    </section>}
  </section>;
}
