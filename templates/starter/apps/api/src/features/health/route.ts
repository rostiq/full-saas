import { createRoute } from '@hono/zod-openapi';
import { healthSchema } from '@full-saas/contracts';

export const healthRoute = createRoute({
  method: 'get',
  path: '/api/health',
  summary: 'Check API and database readiness',
  responses: {
    200: { description: 'Ready', content: { 'application/json': { schema: healthSchema } } },
    503: { description: 'Database unavailable', content: { 'application/json': { schema: healthSchema } } },
  },
});
