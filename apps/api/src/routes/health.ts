import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';

const Health = z
  .object({ database: z.enum(['up', 'down']), release: z.string() })
  .openapi('Health');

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

/** A deploy reads `release` to tell the new version from the old one. */
export function healthRoutes(isDatabaseUp: () => Promise<boolean>, release: string) {
  return new OpenAPIHono().openapi(getHealth, async (c) =>
    (await isDatabaseUp())
      ? c.json({ database: 'up', release }, 200)
      : c.json({ database: 'down', release }, 503),
  );
}
