import { setTimeout as wait } from 'node:timers/promises';
import { close as closeSentry } from '@sentry/node';
import { parseConfig } from './config.ts';
import { startSentry } from './sentry.ts';

// A router can keep sending requests for a moment after the host sends SIGTERM (issue #160).
const STOP_DELAY_MS = 3000;
// Counts from the end of the delay. The host kills the container 10 seconds after SIGTERM
// (deploy/compose.yaml), so the two together must stay under that.
const STOP_LIMIT_MS = 6000;
const SENTRY_LIMIT_MS = 2000;

const config = parseConfig(process.env);
startSentry(config);
// Loaded here, not at the top: Sentry can only instrument modules that load after it starts.
const { createApp } = await import('./app.ts');
const { startServer } = await import('./server.ts');

const { app, closeDatabase } = createApp(config);
const { stop } = startServer(app.fetch, config.port);

// Hosts send SIGTERM to stop the API. As process 1 in a container, Node ignores it by default.
process.once('SIGTERM', async () => {
  console.log(`SIGTERM received: taking requests for ${STOP_DELAY_MS} ms more`);
  await wait(STOP_DELAY_MS);

  console.log('Finishing the requests in progress');
  // `unref` keeps the timer from holding the process open.
  setTimeout(() => {
    console.error(`Still not stopped after ${STOP_LIMIT_MS} ms: exiting anyway`);
    process.exit(1);
  }, STOP_LIMIT_MS).unref();

  await stop();
  await closeDatabase();
  // Sends the last events. Nothing is left to run after this, so Node exits with code 0.
  await closeSentry(SENTRY_LIMIT_MS);
});
