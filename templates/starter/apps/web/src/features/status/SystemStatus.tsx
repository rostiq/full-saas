import { Activity, Database, RefreshCw } from 'lucide-react';
import { Button, Card, StatusBadge } from '@full-saas/ui';
import { useHealth } from './useHealth';
import type { Messages } from '../preferences/messages';
import type { Health } from '@full-saas/contracts';

export function SystemStatus({ copy }: { copy: Messages }) {
  const { state, refresh } = useHealth();
  const loading = state.kind === 'loading';
  const health = state.kind === 'success' ? state.health : undefined;
  return <StatusCard copy={copy} health={health} loading={loading} error={state.kind==='error'} onRefresh={()=>void refresh()}/>;
}

export function StatusCard({copy,health,loading,error,onRefresh}:{copy:Messages;health:Health|undefined;loading:boolean;error:boolean;onRefresh:()=>void}){
  const api=health?.api??'unknown';
  const database=health?.database??'unknown';
  const message=loading?copy.checking:error?copy.unreachable:copy.checked;
  return (
    <Card aria-labelledby="system-heading">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="system-heading" className="text-lg font-semibold">{copy.status}</h2>
          <p role="status" className="mt-1 min-h-6 text-sm text-subtle">{message}</p>
        </div>
        <Button variant="secondary" disabled={loading} onClick={onRefresh}>
          <RefreshCw size={16} aria-hidden="true" /> {copy.refresh}
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-panel border border-line p-4">
          <div className="mb-3 flex items-center gap-2"><Activity size={20} aria-hidden="true" /><h3 className="font-medium">{copy.api}</h3></div>
          <StatusBadge status={api} label={copy[api]} />
        </div>
        <div className="rounded-panel border border-line p-4">
          <div className="mb-3 flex items-center gap-2"><Database size={20} aria-hidden="true" /><h3 className="font-medium">{copy.database}</h3></div>
          <StatusBadge status={database} label={copy[database]} />
        </div>
      </div>
    </Card>
  );
}
