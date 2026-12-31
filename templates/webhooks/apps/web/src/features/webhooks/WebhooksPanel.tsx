import { useEffect,useState } from 'react';
import { Card,LoadingState,ErrorState,EmptyState,ProblemState } from '@full-saas/ui';
import type { WebhookReceipt } from '@full-saas/contracts';
import type { Messages } from '../preferences/messages';
import { readWebhookReceipts } from '../auth/api';

type State={kind:'loading'}|{kind:'error'}|{kind:'denied'}|{kind:'ready';receipts:WebhookReceipt[]};
export function WebhooksPanel({copy,locale}:{copy:Messages;locale:string}){
  const [state,setState]=useState<State>({kind:'loading'});
  const [version,setVersion]=useState(0);
  useEffect(()=>{
    let current=true;
    void readWebhookReceipts().then(result=>{
      if(current)setState(result.ok?{kind:'ready',receipts:result.data.receipts}:{kind:result.reason==='forbidden'||result.reason==='credentials'?'denied':'error'});
    });
    return ()=>{current=false};
  },[version]);
  function retry(){setState({kind:'loading'});setVersion(v=>v+1)}
  if(state.kind==='loading')return <LoadingState label={copy.checking}/>;
  if(state.kind==='denied')return <ProblemState code={403} title={copy.accessDenied}/>;
  if(state.kind==='error')return <ErrorState message={copy.unreachable} retryLabel={copy.refresh} onRetry={retry}/>;
  const date=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'medium'});
  const status={healthy:copy.webhookHealthy,degraded:copy.webhookDegraded,down:copy.webhookDown};
  const rows=state.receipts.map(receipt=>({id:receipt.id,received:date.format(receipt.receivedAt),status:status[receipt.status]}));
  return <Card>
    <h1 className="text-2xl font-bold">{copy.webhooks}</h1>
    <p className="mt-2 text-sm text-subtle">{copy.webhookHint}</p>
    {rows.length===0?<EmptyState>{copy.webhookEmpty}</EmptyState>:<div role="region" tabIndex={0} aria-label={copy.webhooks} className="mt-4 overflow-x-auto focus-visible:outline-action">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">{copy.webhooks}</caption>
        <thead className="border-b border-line"><tr><th scope="col" className="p-2">{copy.webhookEvent}</th><th scope="col" className="p-2">{copy.webhookStatus}</th><th scope="col" className="p-2">{copy.webhookReceived}</th></tr></thead>
        <tbody>{rows.map(row=><tr key={row.id} className="border-b border-line"><th scope="row" className="p-2 font-mono">{row.id}</th><td className="p-2">{row.status}</td><td className="whitespace-nowrap p-2">{row.received}</td></tr>)}</tbody>
      </table>
    </div>}
  </Card>;
}
