import { useCallback, useEffect, useRef, useState } from 'react';
import type { Health } from '@full-saas/contracts';
import { fetchHealth } from './api';

type State = { kind: 'loading' } | { kind: 'success'; health: Health } | { kind: 'error' };

export function useHealth() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const active = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setState({ kind: 'loading' });
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const health = await fetchHealth(controller.signal);
      if (active.current === controller) setState({ kind: 'success', health });
    } catch {
      if (active.current === controller) setState({ kind: 'error' });
    } finally {
      clearTimeout(timeout);
    }
  }, []);
  useEffect(() => {
    void refresh();
    return () => { const controller = active.current; active.current = null; controller?.abort(); };
  }, [refresh]);
  return { state, refresh };
}
