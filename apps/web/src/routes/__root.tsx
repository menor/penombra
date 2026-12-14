import { createRootRoute, Outlet } from '@tanstack/react-router';

export const Route = createRootRoute({
  component: () => (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <Outlet />
    </main>
  ),
  notFoundComponent: () => <p>Page not found.</p>,
});
