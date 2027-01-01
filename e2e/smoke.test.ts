import { expect, test } from '@playwright/test';

test('the site runs the expected release', async ({ request }) => {
  // CI sets RELEASE to the commit hash. Without it, any release will do.
  test.skip(!process.env.RELEASE, 'RELEASE is not set');
  const response = await request.get('/api/health');

  expect(await response.json()).toMatchObject({ release: process.env.RELEASE });
});

// Both titles come from apps/api/fixtures/catalogue/, and are in the real catalogue too.

test('the home page shows a release group title', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Everyday Is Kill' })).toBeVisible();
});

test('a deep link to a client route loads the app, not a 404', async ({ page }) => {
  const response = await page.goto('/release-groups/07fc0d08-7a05-4bf7-abbf-1007e34e54db');

  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: 'BRUTALWAVE' })).toBeVisible();
});

test('the site serves no source maps', async ({ page, request }) => {
  await page.goto('/');
  const script = await page.locator('script[type=module]').first().getAttribute('src');

  expect((await request.get(`${script}`)).status()).toBe(200);
  expect((await request.get(`${script}.map`)).status()).toBe(404);
});
