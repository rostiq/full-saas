import { healthSchema, type Health } from '@full-saas/contracts';

export async function fetchHealth(signal: AbortSignal): Promise<Health> {
  const response = await fetch('/api/health', { signal, headers: { accept: 'application/json' }, cache: 'no-store' });
  if (response.status !== 200 && response.status !== 503) throw new Error('Health request failed');
  const body: unknown = await response.json();
  return healthSchema.parse(body);
}
