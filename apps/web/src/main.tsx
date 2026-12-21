import { captureException, reactErrorHandler } from '@sentry/react';
import { QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRouter, RouterProvider } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { routeTree } from './routeTree.gen.ts';
import { startSentry } from './sentry.ts';
import './styles.css';

startSentry();

const queryClient = new QueryClient({
  // A page shows its own message when a request fails, so the error stops there.
  queryCache: new QueryCache({ onError: (error) => captureException(error) }),
});
const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root element');

createRoot(root, {
  // The router catches errors from pages, so Sentry's global handler never sees them.
  // This option replaces React's own logging, so log here too.
  onCaughtError: reactErrorHandler((error) => console.error(error)),
}).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
