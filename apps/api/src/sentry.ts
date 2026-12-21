import * as Sentry from '@sentry/node';
import type { Config } from './config.ts';

/**
 * Sends every error, and traces for 1 request in 10. Sends no personal data.
 * Call this before the app loads: Sentry instruments Hono and pg while they load.
 */
export function startSentry({ sentryDsn, release }: Config) {
  Sentry.init({
    dsn: sentryDsn,
    release,
    tracesSampleRate: 0.1,
    includeServerName: false,
    // Logged text can hold personal data, such as the values in a PostgreSQL error.
    integrations: (defaults) => defaults.filter(({ name }) => name !== 'Console'),
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: false, response: false },
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
      // Lines of this public repo around the error.
      frameContextLines: 5,
      // Fails the type-check when a Sentry update adds a kind of data.
    } satisfies Sentry.ExhaustiveDataCollection,
  });
}
