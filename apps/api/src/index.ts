import { createApp } from './app.ts';
import { parseConfig } from './config.ts';
import { startServer } from './server.ts';

// Docker kills a container 10 seconds after SIGTERM by default, so the API gives up before that.
const STOP_LIMIT_MS = 8000;

const config = parseConfig(process.env);
const { app, closeDatabase } = createApp(config);
const { stop } = startServer(app.fetch, config.port);

// Hosts send SIGTERM to stop the API. As process 1 in a container, Node ignores it by default.
process.once('SIGTERM', async () => {
  console.log('SIGTERM received: finishing the requests in progress');
  // `unref` keeps the timer from holding the process open.
  setTimeout(() => {
    console.error(`Still not stopped after ${STOP_LIMIT_MS} ms: exiting anyway`);
    process.exit(1);
  }, STOP_LIMIT_MS).unref();

  await stop();
  // Nothing is left to run after this, so Node exits with code 0.
  await closeDatabase();
});
