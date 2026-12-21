import { sentryVitePlugin } from '@sentry/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Only CI has the token, and only on `main`.
const canUpload = Boolean(process.env.SENTRY_AUTH_TOKEN);

export default defineConfig({
  plugins: [
    // Must run before the React plugin. Writes the committed route tree.
    tanstackRouter({
      target: 'react',
      generatedRouteTree: 'src/routeTree.gen.ts',
      quoteStyle: 'single',
      semicolons: true,
    }),
    react(),
    tailwindcss(),
    sentryVitePlugin({
      org: process.env.SENTRY_ORG,
      project: 'penombra-web',
      authToken: process.env.SENTRY_AUTH_TOKEN,
      telemetry: false,
      // The plugin only logs a failed upload by default. Throwing fails the build before the deploy.
      errorHandler: (error) => {
        throw error;
      },
      // The API serves every file in the build output, so no source map may stay there.
      sourcemaps: { upload: canUpload, delete: true },
      release: {
        name: process.env.VITE_RELEASE,
        // src/sentry.ts sets the release.
        inject: false,
        create: canUpload,
        // The Docker build has no git repository.
        setCommits: false,
        deploy: false,
      },
      bundleSizeOptimizations: { excludeDebugStatements: true, excludeTracing: true },
    }),
  ],
  server: {
    // `pnpm dev` runs the API on this port: apps/api/.env.development
    proxy: { '/api': 'http://127.0.0.1:3000' },
  },
});
