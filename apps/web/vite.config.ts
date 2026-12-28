import { sentryVitePlugin } from '@sentry/vite-plugin';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Only CI has the token, and only on `main`.
const canUpload = Boolean(process.env.SENTRY_AUTH_TOKEN);
// CI names each release by its commit hash.
const release = process.env.VITE_RELEASE;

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
      // The API sends the same release name, so 1 release covers both projects.
      // The source maps go to both too: the plugin has 1 project setting.
      project: ['penombra-web', 'penombra-api'],
      authToken: process.env.SENTRY_AUTH_TOKEN,
      telemetry: false,
      // The plugin only logs a failed upload by default. Throwing fails the build before the deploy.
      errorHandler: (error) => {
        throw error;
      },
      // The API serves every file in the build output, so no source map may stay there.
      sourcemaps: { upload: canUpload, delete: true },
      release: {
        name: release,
        // src/sentry.ts sets the release.
        inject: false,
        create: canUpload,
        // The Docker build has no git repository, so name the commit. Sentry reads the rest from GitHub.
        // An empty commit fails the build.
        setCommits: canUpload && {
          repo: 'menor/penombra',
          commit: release ?? '',
        },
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
