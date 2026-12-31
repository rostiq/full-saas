import { useCallback,useEffect,useRef,useState } from 'react';
import { Button,Card,DataPagination,EmptyState,ErrorState,LoadingState,Notice } from '@full-saas/ui';
import type { Locale,Notification,NotificationPage } from '@full-saas/contracts';
import { queryNotifications,readNotification,type Failure } from '../auth/api';
import type { Messages } from '../preferences/messages';

type Cursors=(string|null)[];
type Result={kind:'loading'|'error'}|{kind:'ready';page:NotificationPage};
function date(value:number,locale:Locale){
  return new Intl.DateTimeFormat(locale==='uk'?'uk-UA':'en-US',{dateStyle:'medium',timeStyle:'short'}).format(value);
}
function denied(reason:Failure){return reason==='credentials'||reason==='forbidden'}
function NotificationItem({item,copy,locale,busy,onRead}:{item:Notification;copy:Messages;locale:Locale;busy:boolean;onRead:(id:string)=>void}){
  const occurred=date(item.occurredAt,locale);
  function mark(){if(!busy&&item.readAt===null)onRead(item.id)}
  return <li><Card>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-semibold">{copy.accountAccessChanged}</h2>
      <span aria-live="polite" className="text-sm text-subtle">{item.readAt===null?copy.unreadNotification:copy.readNotification}</span>
    </div>
    <p className="mt-2 text-sm text-subtle">{occurred}</p>
    <p className="mt-2">{copy.accountRole}: {copy[item.previousRole]} → {copy[item.nextRole]}</p>
    <p>{copy.accountState}: {copy[item.previousState]} → {copy[item.nextState]}</p>
    <Button className="mt-3 aria-disabled:opacity-50" variant="secondary" aria-disabled={busy||item.readAt!==null} onClick={mark}>{item.readAt===null?copy.markNotificationRead:copy.readNotification}</Button>
  </Card></li>;
}
export function NotificationPanel({copy,locale,onDenied}:{copy:Messages;locale:Locale;onDenied:()=>void}){
  const [state,setState]=useState<Result>({kind:'loading'});
  const [cursors,setCursors]=useState<Cursors>([null]);
  const [busy,setBusy]=useState(false);
  const [failure,setFailure]=useState(false);
  const generation=useRef({id:0});
  const load=useCallback(async(stack:Cursors)=>{
    const token=++generation.current.id;
    setState({kind:'loading'});setCursors(stack);setBusy(false);setFailure(false);
    const result=await queryNotifications({cursor:stack.at(-1)??null});
    if(generation.current.id!==token)return;
    if(result.ok)setState({kind:'ready',page:result.data});
    else{setState({kind:'error'});if(denied(result.reason))onDenied()}
  },[onDenied]);
  useEffect(()=>{const tracker=generation.current;void load([null]);return()=>{tracker.id++}},[load]);
  async function mark(id:string){
    const token=generation.current.id;
    setBusy(true);setFailure(false);
    const result=await readNotification({id});
    if(generation.current.id!==token)return;
    setBusy(false);
    if(!result.ok){setFailure(true);if(denied(result.reason)){setState({kind:'error'});onDenied()}return}
    setState(current=>current.kind==='ready'?{kind:'ready',page:{...current.page,items:current.page.items.map(item=>item.id===result.data.id?{...item,readAt:result.data.readAt}:item)}}:current);
  }
  function onRead(id:string){void mark(id)}
  function retry(){void load(cursors)}
  function first(){void load([null])}
  function previous(){void load(cursors.slice(0,-1))}
  function next(){if(state.kind==='ready'&&state.page.nextCursor)void load([...cursors,state.page.nextCursor])}
  return <section className="min-w-0 space-y-4">
    <h1 className="text-3xl font-bold tracking-tight">{copy.notifications}</h1>
    {state.kind==='loading'&&<LoadingState label={copy.checking} skeleton/>}
    {state.kind==='error'&&<ErrorState message={copy.serviceError} retryLabel={copy.refresh} onRetry={retry}/>}
    {state.kind==='ready'&&<>
      {failure&&<Notice tone="negative">{copy.serviceErrorDetail}</Notice>}
      {state.page.items.length===0?<EmptyState>{copy.noNotifications}</EmptyState>:
        <ul className="space-y-3">{state.page.items.map(item=><NotificationItem key={item.id} item={item} copy={copy} locale={locale} busy={busy} onRead={onRead}/>)}</ul>}
      <DataPagination label={copy.notifications} pageLabel={copy.page+' '+cursors.length} firstLabel={copy.firstPage} previousLabel={copy.previousPage} nextLabel={copy.nextPage} canPrevious={!busy&&cursors.length>1} canNext={!busy&&state.page.nextCursor!==null} onFirst={first} onPrevious={previous} onNext={next}/>
    </>}
  </section>;
}
