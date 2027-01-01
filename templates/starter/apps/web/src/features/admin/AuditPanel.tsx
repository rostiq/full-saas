import { useCallback,useEffect,useRef,useState } from 'react';
import { Card,DataPagination,EmptyState,ErrorState,LoadingState } from '@full-saas/ui';
import type { AdminAuditEntry,AdminAuditPage,Locale } from '@full-saas/contracts';
import type { Messages } from '../preferences/messages';
import { readAdminAudit,type Failure } from '../auth/api';

type Cursors=(string|null)[];
type Result={kind:'loading'}|{kind:'error';reason:Failure}|{kind:'ready';page:AdminAuditPage};
function AuditEntry({item,copy,locale}:{item:AdminAuditEntry;copy:Messages;locale:Locale}){
  const occurred=new Intl.DateTimeFormat(locale==='uk'?'uk-UA':'en-US',{dateStyle:'medium',timeStyle:'medium'}).format(item.occurredAt);
  return <li><Card className="min-w-0">
    <p className="font-semibold">{occurred}</p>
    <dl className="mt-2 grid gap-1 break-all text-sm">
      <div><dt className="text-subtle">{copy.auditActor}</dt><dd>{item.actorId}</dd></div>
      <div><dt className="text-subtle">{copy.auditTarget}</dt><dd>{item.targetId}</dd></div>
      <div><dt className="text-subtle">{copy.accountRole}</dt><dd>{copy[item.previousRole]} → {copy[item.nextRole]}</dd></div>
      <div><dt className="text-subtle">{copy.accountState}</dt><dd>{copy[item.previousState]} → {copy[item.nextState]}</dd></div>
      <div><dt className="text-subtle">{copy.auditRevision}</dt><dd>{item.previousRevision} → {item.nextRevision}</dd></div>
      <div><dt className="text-subtle">{copy.auditOperation}</dt><dd>{item.id}</dd></div>
    </dl>
  </Card></li>;
}
export function AuditPanel({copy,locale,onDenied}:{copy:Messages;locale:Locale;onDenied:()=>void}){
  const [state,setState]=useState<Result>({kind:'loading'});
  const [cursors,setCursors]=useState<Cursors>([null]);
  const generation=useRef({id:0});
  const load=useCallback(async(stack:Cursors)=>{
    const token=++generation.current.id;
    setState({kind:'loading'});setCursors(stack);
    const result=await readAdminAudit(stack.at(-1)??null);
    if(generation.current.id!==token)return;
    if(result.ok)setState({kind:'ready',page:result.data});
    else{setState({kind:'error',reason:result.reason});if(result.reason==='credentials'||result.reason==='forbidden')onDenied()}
  },[onDenied]);
  useEffect(()=>{const tracker=generation.current;void load([null]);return()=>{tracker.id++}},[load]);
  function first(){void load([null])}
  function retry(){void load(state.kind==='error'&&state.reason==='conflict'?[null]:cursors)}
  function previous(){if(cursors.length>1)void load(cursors.slice(0,-1))}
  function next(){if(state.kind==='ready'&&state.page.nextCursor)void load([...cursors,state.page.nextCursor])}
  const ready=state.kind==='ready';
  return <section className="min-w-0 space-y-4">
    <h1 className="text-2xl font-bold">{copy.audit}</h1>
    <a className="inline-block rounded-control px-2 py-3 font-semibold text-action" href="/app/admin/users">{copy.administrationTitle}</a>
    {state.kind==='loading'&&<LoadingState label={copy.checking} skeleton/>}
    {state.kind==='error'&&<ErrorState message={copy.serviceError} retryLabel={copy.refresh} onRetry={retry}/>}
    {ready&&<>
      {state.page.items.length===0?<EmptyState>{copy.auditEmpty}</EmptyState>:<ul aria-label={copy.audit} className="grid gap-3">{state.page.items.map(item=><AuditEntry key={item.id} item={item} copy={copy} locale={locale}/>)}</ul>}
      <DataPagination label={copy.audit} pageLabel={copy.page+' '+cursors.length} firstLabel={copy.firstPage} previousLabel={copy.previousPage} nextLabel={copy.nextPage} canPrevious={cursors.length>1} canNext={state.page.nextCursor!==null} onFirst={first} onPrevious={previous} onNext={next}/>
    </>}
  </section>;
}
