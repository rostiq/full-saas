import { describe, expect, it } from 'vitest';
import { createApp } from '../apps/api/src/app';
import { healthSchema } from '@full-saas/contracts';
describe('public health API', () => {
  it('reports ready only with an available database', async () => {
    const app = createApp(async () => true);
    const response = await app.request('/api/health', undefined, {});
    expect(response.status).toBe(200);
    expect(healthSchema.parse(await response.json())).toEqual({ status: 'ready', api: 'up', database: 'up' });
    expect(response.headers.get('cache-control')).toBe('no-store');
  });
  it('returns a bounded error status without exposing database details', async () => {
    const app = createApp(async () => { throw new Error('private connection data'); });
    const response = await app.request('/api/health', undefined, {});
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: 'degraded', api: 'up', database: 'down' });
  });
  it('serves its contract and rejects unknown API paths', async () => {
    const app = createApp(async () => false);
    const contract = await app.request('/api/openapi.json');
    expect(contract.status).toBe(200);
    expect(await contract.json()).toMatchObject({ paths: { '/api/health': { get: {} } } });
    expect((await app.request('/api/missing')).status).toBe(404);
  });
});
