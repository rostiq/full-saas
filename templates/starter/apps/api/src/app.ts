import { OpenAPIHono } from '@hono/zod-openapi';
import { secureHeaders } from 'hono/secure-headers';
import { observeApiFailures,type FailureSink } from './observability/request';
import { checkDatabase } from './db/health';
import { healthRoute } from './features/health/route';
import { handleLocalAuth } from './features/auth/routes';
import { adminRoute } from './features/admin/routes';
import { profileRoute } from './features/profile/routes';
import { workspaceSummary } from './features/workspace/summary';
import type { AuthBindings } from './features/auth/config';
type Bindings = AuthBindings;
type DatabaseCheck = (db: D1Database | undefined) => Promise<boolean>;

export function createApp(check: DatabaseCheck = checkDatabase, failureSink?:FailureSink) {
  const app = new OpenAPIHono<{ Bindings: Bindings }>();
  app.use('/api/*', observeApiFailures(failureSink));
  app.use('/api/*', secureHeaders());
  app.openapi(healthRoute, async context => {
    let ready = false;
    try { ready = await check(context.env?.DB); }
    catch { /* bounded 503 is observed by the redacted request boundary */ }
    context.header('Cache-Control', 'no-store');
    if (ready) return context.json({ status: 'ready', api: 'up', database: 'up' }, 200);
    return context.json({ status: 'degraded', api: 'up', database: 'down' }, 503);
  });
  app.all('/api/auth/*', context=>handleLocalAuth(context.req.raw,context.env));
  app.all('/api/app/summary',context=>workspaceSummary(context.req.raw,context.env));
  app.all('/api/app/admin/users',context=>adminRoute(context.req.raw,context.env));
  app.all('/api/app/admin/users/query',context=>adminRoute(context.req.raw,context.env));
  app.all('/api/app/admin/access',context=>adminRoute(context.req.raw,context.env));
  app.all('/api/app/admin/audit',context=>adminRoute(context.req.raw,context.env));
  app.all('/api/app/profile',context=>profileRoute(context.req.raw,context.env));
  app.doc('/api/openapi.json', { openapi: '3.1.0', info: { title: '__PROJECT_NAME__ API', version: '0.1.0' } });
  app.notFound(context => context.json({ error: { code: 'NOT_FOUND', message: 'Resource not found' } }, 404));
  app.onError((_error, context) => context.json({ error: { code: 'INTERNAL_ERROR', message: 'Unexpected error' } }, 500));
  return app;
}
