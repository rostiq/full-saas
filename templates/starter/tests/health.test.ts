import { describe, expect, it } from 'vitest';
import { createApp } from '../apps/api/src/app';
import type { ApiFailureEvent } from '../apps/api/src/observability/request';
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

describe('redacted request observations',()=>{
  it('creates its own request ID and logs only allowlisted fields for failures',async()=>{
    const events:ApiFailureEvent[]=[];
    const app=createApp(async()=>{throw Error('synthetic private database detail')},event=>events.push(event));
    const headers={'X-Request-Id':'synthetic-injected-id','Cookie':'synthetic-cookie','User-Agent':'synthetic-person@example.invalid'};
    const health=await app.request('/api/health?token=synthetic-query',{headers});
    expect(health.status).toBe(503);
    const requestId=health.headers.get('x-request-id');
    expect(requestId).toMatch(/^[a-f0-9-]{36}$/u);
    expect(requestId).not.toBe(headers['X-Request-Id']);
    const unknown=await app.request('/api/synthetic-person@example.invalid?private=example',{method:'POST',headers,body:'synthetic-body'});
    expect(unknown.status).toBe(404);
    expect(events).toHaveLength(2);
    expect(events[0]).toEqual({event:'api.failure',requestId,route:'health',method:'GET',status:503,durationMs:expect.any(Number)});
    expect(events[1]).toEqual({event:'api.failure',requestId:unknown.headers.get('x-request-id'),route:'unknown',method:'POST',status:404,durationMs:expect.any(Number)});
    expect(JSON.stringify(events)).not.toMatch(/synthetic-|@example/);
    expect(events.every(event=>event.durationMs>=0&&event.durationMs<=60_000)).toBe(true);
  });
  it('does not log successful requests and does not alter responses when the sink fails',async()=>{
    const events:ApiFailureEvent[]=[];
    const good=createApp(async()=>true,event=>events.push(event));
    const reply=await good.request('/api/health');
    expect(reply.status).toBe(200);
    expect(reply.headers.get('x-request-id')).toMatch(/^[a-f0-9-]{36}$/u);
    expect(events).toEqual([]);
    const bad=createApp(async()=>false,()=>{throw Error('synthetic unavailable sink')});
    const rejected=await bad.request('/api/health');
    expect(rejected.status).toBe(503);
    expect(rejected.headers.get('x-request-id')).toMatch(/^[a-f0-9-]{36}$/u);
  });
});
