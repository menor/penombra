import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { parseConfig } from './config.ts';

const config = parseConfig(process.env);
serve({ fetch: createApp(config).fetch, port: config.port }, ({ port }) =>
  console.log(`API listening on port ${port}`),
);
