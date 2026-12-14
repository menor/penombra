import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    // The default is the local stack from `pnpm stack:up`. Set BASE_URL to test another host.
    baseURL: process.env.BASE_URL ?? 'http://localhost',
  },
});
