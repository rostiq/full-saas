import { Activity, Database, RefreshCw } from 'lucide-react';
import { Button, Card, StatusBadge } from '@full-saas/ui';
import { useHealth } from './useHealth';

export function SystemStatus() {
  const { state, refresh } = useHealth();
  const loading = state.kind === 'loading';
  const health = state.kind === 'success' ? state.health : undefined;
  const api = health?.api ?? 'unknown';
  const database = health?.database ?? 'unknown';
  const message = loading ? 'Checking the API and database…' : state.kind === 'error'
    ? 'Could not reach the service. Try refreshing.' : 'Latest check completed.';
  function handleRefresh() { void refresh(); }
  return (
    <Card aria-labelledby="system-heading">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="system-heading" className="text-lg font-semibold">System status</h2>
          <p role="status" className="mt-1 min-h-6 text-sm text-subtle">{message}</p>
        </div>
        <Button variant="secondary" disabled={loading} onClick={handleRefresh}>
          <RefreshCw size={16} aria-hidden="true" /> Refresh
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-panel border border-line p-4">
          <div className="mb-3 flex items-center gap-2"><Activity size={20} aria-hidden="true" /><h3 className="font-medium">API</h3></div>
          <StatusBadge status={api} />
        </div>
        <div className="rounded-panel border border-line p-4">
          <div className="mb-3 flex items-center gap-2"><Database size={20} aria-hidden="true" /><h3 className="font-medium">Database</h3></div>
          <StatusBadge status={database} />
        </div>
      </div>
    </Card>
  );
}
