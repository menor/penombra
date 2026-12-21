import { serveStatic } from '@hono/node-server/serve-static';
import { OpenAPIHono } from '@hono/zod-openapi';
import { compress } from 'hono/compress';
import type { Config } from './config.ts';
import { createDatabase, isDatabaseUp } from './db/client.ts';
import { createCatalogue } from './modules/catalogue/index.ts';
import { healthRoutes } from './routes/health.ts';
import { releaseGroupRoutes } from './routes/release-groups.ts';
import { testErrorRoutes } from './routes/test-error.ts';

/** Call `closeDatabase` once the app serves no more requests. */
export function createApp(config: Config) {
  const db = createDatabase(config.databaseUrl);

  const app = new OpenAPIHono();
  // Not every host has a proxy that compresses. Caddy passes on a response that is already compressed.
  app.use(compress());
  app.route(
    '/api',
    healthRoutes(() => isDatabaseUp(db), config.release),
  );
  app.route('/api', releaseGroupRoutes(createCatalogue(db)));
  app.route('/api', testErrorRoutes(config.testErrorSecret));
  app.doc31('/api/openapi.json', {
    openapi: '3.1.0',
    info: { title: 'Penombra API', version: '0.1.0' },
  });

  // An unknown API path stays a 404. Any other unknown path is a client route.
  app.all('/api/*', (c) => c.notFound());
  // A deploy can rename the built files, so a browser must not reuse an old entry page unchecked.
  // The entry page is the only HTML the API serves.
  app.use(async (c, next) => {
    await next();
    if (c.res.headers.get('Content-Type')?.startsWith('text/html')) {
      c.header('Cache-Control', 'no-cache');
    }
  });
  app.use(serveStatic({ root: config.webRoot }));
  // A missing built file is a 404, so a broken page shows up in logs and monitors.
  app.all('/assets/*', (c) => c.notFound());
  app.use(serveStatic({ root: config.webRoot, path: 'index.html' }));
  return { app, closeDatabase: () => db.destroy() };
}
