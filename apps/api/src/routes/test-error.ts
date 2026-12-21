import { Hono } from 'hono';

/**
 * Proves that errors reach Sentry. Without the secret it answers like an unknown route.
 * A plain Hono route, so the public OpenAPI document does not list it.
 */
export function testErrorRoutes(secret: string) {
  return new Hono().post('/test-error', (c) => {
    if (c.req.header('X-Test-Error-Secret') !== secret) return c.notFound();
    throw new Error('Test error, raised on purpose');
  });
}
