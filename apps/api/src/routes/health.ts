import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import type { Catalogue } from '../modules/catalogue/index.ts';

const Health = z
  .object({
    database: z.enum(['up', 'down']),
    release: z.string(),
    catalogue: z.string().nullable().openapi({
      description:
        'The identity of the loaded catalogue: the SHA-256 of its summary file. Null when none is loaded or the database is down.',
    }),
  })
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

/** A deploy reads `release` and `catalogue` to tell the new version and its data from the old. */
export function healthRoutes({ getLoadedIdentity }: Catalogue, release: string) {
  return new OpenAPIHono().openapi(getHealth, async (c) => {
    try {
      // Answers in time, even when the database goes silent on an open connection.
      const catalogue = (await getLoadedIdentity(AbortSignal.timeout(3000))) ?? null;
      return c.json({ database: 'up', release, catalogue }, 200);
    } catch (error) {
      console.error('Health check query failed:', error);
      return c.json({ database: 'down', release, catalogue: null }, 503);
    }
  });
}
