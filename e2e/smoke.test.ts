import { expect, test } from '@playwright/test';

// Both titles come from apps/api/fixtures/release-groups.json.

test('the home page shows a release group title', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Everyday Is Kill' })).toBeVisible();
});

test('a deep link to a client route loads the app, not a 404', async ({ page }) => {
  const response = await page.goto('/release-groups/07fc0d08-7a05-4bf7-abbf-1007e34e54db');

  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'BRUTALWAVE' })).toBeVisible();
});
