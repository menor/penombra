import * as Sentry from '@sentry/react';

/**
 * Sends every error, and no personal data. Session Replay stays off: nothing adds it.
 * Only the image that CI builds on `main` has a DSN. Without one, Sentry sends nothing.
 */
export function startSentry() {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    release: import.meta.env.VITE_RELEASE,
    integrations: (defaults) => [
      // Console text and the labels of clicked elements can hold list text.
      ...defaults.filter(({ name }) => name !== 'Console' && name !== 'Breadcrumbs'),
      Sentry.breadcrumbsIntegration({ dom: false }),
    ],
    // Keep in step with apps/api/src/sentry.ts.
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
      frameContextLines: 5,
      // Fails the type-check when a Sentry update adds a kind of data.
    } satisfies Sentry.ExhaustiveDataCollection,
  });
}
