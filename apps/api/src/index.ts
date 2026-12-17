import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { parseConfig } from './config.ts';

const config = parseConfig(process.env);
const { app, closeDatabase } = createApp(config);
const server = serve({ fetch: app.fetch, port: config.port }, ({ port }) =>
  console.log(`API listening on port ${port}`),
);

// Docker kills a container 10 seconds after SIGTERM, so the API gives up before that.
const STOP_LIMIT_MS = 8000;

// Hosts send SIGTERM to stop the API. As process 1 in a container, Node ignores it by default.
process.once('SIGTERM', () => {
  console.log('SIGTERM received: finishing the requests in progress');
  // Takes no new requests, then calls back once the last response is sent.
  // With no server and no database connection left, Node exits with code 0.
  server.close(() => void closeDatabase());
  // `close` drops only the connections idle right now. A client or proxy keeps the others
  // open after their last response, so drop those too as they fall idle.
  setInterval(() => {
    if ('closeIdleConnections' in server) server.closeIdleConnections();
  }, 100).unref();
  // `unref` keeps these timers from holding the process open.
  setTimeout(() => {
    console.error(`Requests still in progress after ${STOP_LIMIT_MS} ms: cutting them off`);
    process.exit(1);
  }, STOP_LIMIT_MS).unref();
});
