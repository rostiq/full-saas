import { useEffect,useState } from 'react';
import { Card,LoadingState,ErrorState,EmptyState,ProblemState } from '@full-saas/ui';
import { analyticsDayMs,type AnalyticsSummary } from '@full-saas/contracts';
import type { Messages } from '../preferences/messages';
import { readAnalytics } from '../auth/api';

type State={kind:'loading'}|{kind:'error'}|{kind:'denied'}|{kind:'ready';data:AnalyticsSummary};
export function AnalyticsPanel({copy,locale}:{copy:Messages;locale:string}){
  const [state,setState]=useState<State>({kind:'loading'});
  const [version,setVersion]=useState(0);
  useEffect(()=>{
    let current=true;
    void readAnalytics().then(result=>{
      if(current)setState(result.ok?{kind:'ready',data:result.data}:{kind:result.reason==='forbidden'||result.reason==='credentials'?'denied':'error'});
    });
    return ()=>{current=false};
  },[version]);
  const date=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'UTC'});
  const number=new Intl.NumberFormat(locale);
  function retry(){setState({kind:'loading'});setVersion(v=>v+1)}
  if(state.kind==='loading')return <LoadingState label={copy.checking}/>;
  if(state.kind==='denied')return <ProblemState code={403} title={copy.accessDenied}/>;
  if(state.kind==='error')return <ErrorState message={copy.unreachable} retryLabel={copy.refresh} onRetry={retry}/>;
  const headings=[copy.analyticsDay,copy.analyticsWorkspace,copy.analyticsProfileReads,copy.analyticsProfileUpdates];
  const rows=state.data.days.map(day=>({id:day.day,date:date.format(day.day*analyticsDayMs),values:[day.workspaceReads,day.profileReads,day.profileUpdates].map(value=>number.format(value))}));
  return <Card>
    <h1 className="text-2xl font-bold">{copy.analytics}</h1>
    <p className="mt-2 text-sm text-subtle">{copy.analyticsHint}</p>
    {state.data.days.length===0?<EmptyState>{copy.analyticsEmpty}</EmptyState>:<div className="mt-4 overflow-x-auto focus-visible:outline-action" role="region" aria-label={copy.analytics} tabIndex={0}>
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{copy.analytics}</caption>
        <thead className="border-b border-line"><tr>{headings.map(title=><th key={title} scope="col" className="p-2">{title}</th>)}</tr></thead>
        <tbody>{rows.map(row=><tr key={row.id} className="border-b border-line">
          <th scope="row" className="whitespace-nowrap p-2">{row.date}</th>
          {row.values.map((value,i)=><td key={i} className="p-2">{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div>}
  </Card>;
}
