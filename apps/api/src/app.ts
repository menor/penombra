import { OpenAPIHono } from '@hono/zod-openapi';
import type { Config } from './config.ts';
import { createDatabase, isDatabaseUp } from './db/client.ts';
import { createCatalogue } from './modules/catalogue/index.ts';
import { healthRoutes } from './routes/health.ts';
import { releaseGroupRoutes } from './routes/release-groups.ts';

export function createApp(config: Config) {
  const db = createDatabase(config.databaseUrl);

  const app = new OpenAPIHono();
  app.route(
    '/api',
    healthRoutes(() => isDatabaseUp(db)),
  );
  app.route('/api', releaseGroupRoutes(createCatalogue(db)));
  app.doc31('/api/openapi.json', {
    openapi: '3.1.0',
    info: { title: 'Penombra API', version: '0.1.0' },
  });
  return app;
}
