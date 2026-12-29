import { defineConfig } from 'vitest/config';

// Same settings as the local scripts. Real environment variables win, as in CI.
process.loadEnvFile(new URL('.env.development', import.meta.url));

export default defineConfig({
  test: {
    globalSetup: 'src/db/test-setup.ts',
    // Many tests start real processes, next to the containers of the import tests.
    testTimeout: 20_000,
  },
});
