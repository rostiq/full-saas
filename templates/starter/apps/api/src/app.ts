import { OpenAPIHono } from '@hono/zod-openapi';
import { secureHeaders } from 'hono/secure-headers';
import { checkDatabase } from './db/health';
import { healthRoute } from './features/health/route';
type Bindings = { DB?: D1Database };
type DatabaseCheck = (db: D1Database | undefined) => Promise<boolean>;

export function createApp(check: DatabaseCheck = checkDatabase) {
  const app = new OpenAPIHono<{ Bindings: Bindings }>();
  app.use('/api/*', secureHeaders());
  app.openapi(healthRoute, async context => {
    let ready = false;
    try { ready = await check(context.env?.DB); }
    catch { console.error('Database health check failed'); }
    context.header('Cache-Control', 'no-store');
    if (ready) return context.json({ status: 'ready', api: 'up', database: 'up' }, 200);
    return context.json({ status: 'degraded', api: 'up', database: 'down' }, 503);
  });
  app.doc('/api/openapi.json', { openapi: '3.1.0', info: { title: '__PROJECT_NAME__ API', version: '0.1.0' } });
  app.notFound(context => context.json({ error: { code: 'NOT_FOUND', message: 'Resource not found' } }, 404));
  app.onError((_error, context) => context.json({ error: { code: 'INTERNAL_ERROR', message: 'Unexpected error' } }, 500));
  return app;
}
