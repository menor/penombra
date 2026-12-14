import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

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
  ],
  server: {
    // `pnpm dev` runs the API on this port: apps/api/.env.development
    proxy: { '/api': 'http://127.0.0.1:3000' },
  },
});
