import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

const Health = z.object({ database: z.enum(['up', 'down']) }).openapi('Health');

const getHealth = createRoute({
  method: 'get',
  path: '/health',
  responses: {
    200: {
      description: 'The database answers',
      content: { 'application/json': { schema: Health } },
    },
    503: {
      description: 'The database does not answer',
      content: { 'application/json': { schema: Health } },
    },
  },
});

export function healthRoutes(isDatabaseUp: () => Promise<boolean>) {
  return new OpenAPIHono().openapi(getHealth, async (c) =>
    (await isDatabaseUp()) ? c.json({ database: 'up' }, 200) : c.json({ database: 'down' }, 503),
  );
}
