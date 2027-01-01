import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { expect, onTestFinished, test } from 'vitest';
import { createApp } from './app.ts';
import { parseConfig } from './config.ts';

test.each(['DATABASE_URL', 'CATALOGUE_FOLDER', 'RELEASE', 'SENTRY_DSN', 'TEST_ERROR_SECRET'])(
  'building the app without %s throws, naming the setting',
  (setting) => {
    const environment = { ...process.env, [setting]: undefined };

    expect(() => createApp(parseConfig(environment))).toThrow(setting);
  },
);

test('building the app with a Sentry address that has no key throws, naming the setting', () => {
  const environment = { ...process.env, SENTRY_DSN: 'https://example.com' };

  expect(() => createApp(parseConfig(environment))).toThrow('SENTRY_DSN');
});

const config = parseConfig(process.env);
const { app } = createApp(config);

test('a malformed MusicBrainz ID returns 400', async () => {
  const response = await app.request('/api/release-groups/not-a-musicbrainz-id');

  expect(response.status).toBe(400);
});

test('health returns 503 with the database unreachable', async () => {
  // Nothing listens on port 1.
  const databaseUrl = 'postgres://penombra@127.0.0.1:1/penombra';
  const response = await createApp({ ...config, databaseUrl }).app.request('/api/health');

  expect(response.status).toBe(503);
});

test('health returns 503 when the database accepts a connection, then goes silent', async () => {
  // PostgreSQL wire messages: AuthenticationOk, then ReadyForQuery. No query gets an answer.
  const handshake = Buffer.from([0x52, 0, 0, 0, 8, 0, 0, 0, 0, 0x5a, 0, 0, 0, 5, 0x49]);
  const server = createServer((socket) => socket.once('data', () => socket.write(handshake)));
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const { port } = server.address() as AddressInfo;

  const databaseUrl = `postgres://penombra@127.0.0.1:${port}/penombra`;
  const response = await createApp({ ...config, databaseUrl }).app.request('/api/health');

  expect(response.status).toBe(503);
});

test('the OpenAPI document is served and lists the release group route', async () => {
  const response = await app.request('/api/openapi.json');

  expect(response.status).toBe(200);
  expect(await response.json()).toHaveProperty(['paths', '/api/release-groups/{mbid}', 'get']);
});

test('a known release group returns 200 with its title and year', async () => {
  const response = await app.request('/api/release-groups/0713c531-8d14-4fd2-98ec-39da40c7190c');

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    mbid: '0713c531-8d14-4fd2-98ec-39da40c7190c',
    title: 'Everyday Is Kill',
    firstReleaseYear: 2017,
  });
});

test('a release group with no release date returns 200 with a null year', async () => {
  const response = await app.request('/api/release-groups/0bfbd07f-83c7-43c5-9842-861de2ad21c1');

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    title: "SAINT LAURENT WOMEN'S SUMMER 23",
    firstReleaseYear: null,
  });
});

test('an unknown MusicBrainz ID returns 404', async () => {
  const response = await app.request('/api/release-groups/00000000-0000-4000-8000-000000000000');

  expect(response.status).toBe(404);
  // Hono also answers 404 for a missing route. This body comes only from the route.
  expect(await response.json()).toEqual({ error: 'Release group not found' });
});

test('health returns 200 and names the running release and the loaded catalogue', async () => {
  // The global setup loads this folder. A catalogue's identity is the SHA-256 of its summary file.
  const summary = await readFile(join(config.catalogueFolder, 'summary.json'));
  const catalogue = createHash('sha256').update(summary).digest('hex');

  const response = await createApp({ ...config, release: 'abc123' }).app.request('/api/health');

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ database: 'up', release: 'abc123', catalogue });
});

test.each([
  { name: 'no secret header', headers: undefined },
  { name: 'a wrong secret', headers: { 'X-Test-Error-Secret': 'wrong' } },
])('the test error route returns 404 with $name, like an unknown route', async ({ headers }) => {
  const response = await app.request('/api/test-error', { method: 'POST', headers });
  const unknown = await app.request('/api/no-such-route', { method: 'POST' });

  expect(response.status).toBe(404);
  expect(await response.text()).toBe(await unknown.text());
});

test('the test error route raises an error with the secret header', async () => {
  const response = await createApp({ ...config, testErrorSecret: 'open sesame' }).app.request(
    '/api/test-error',
    { method: 'POST', headers: { 'X-Test-Error-Secret': 'open sesame' } },
  );

  expect(response.status).toBe(500);
});

/** A stand-in for the output of `pnpm build`, so these tests need no build. */
async function createAppWithWebFiles() {
  const webRoot = await mkdtemp(join(tmpdir(), 'penombra-web-'));
  onTestFinished(() => rm(webRoot, { recursive: true }));
  await writeFile(join(webRoot, 'index.html'), '<title>Entry page</title>');
  await mkdir(join(webRoot, 'assets'));
  await writeFile(join(webRoot, 'assets/main.js'), 'console.log("main");');
  // Large enough that compressing them saves bytes.
  await writeFile(join(webRoot, 'assets/large.js'), 'console.log("large");\n'.repeat(200));
  await writeFile(join(webRoot, 'assets/large.css'), 'body { color: black; }\n'.repeat(200));
  return createApp({ ...config, webRoot }).app;
}

test('the home page and built files of the web app are served', async () => {
  const appWithWebFiles = await createAppWithWebFiles();

  const home = await appWithWebFiles.request('/');
  expect(home.status).toBe(200);
  expect(await home.text()).toBe('<title>Entry page</title>');

  const script = await appWithWebFiles.request('/assets/main.js');
  expect(script.status).toBe(200);
  expect(script.headers.get('content-type')).toContain('text/javascript');
  expect(await script.text()).toBe('console.log("main");');
});

test('a deep link to a client route returns the entry page', async () => {
  const response = await (await createAppWithWebFiles()).request('/release-groups/some-id');

  expect(response.status).toBe(200);
  expect(response.headers.get('content-type')).toContain('text/html');
  expect(await response.text()).toBe('<title>Entry page</title>');
});

test('an unknown API path returns 404, not the entry page', async () => {
  const response = await (await createAppWithWebFiles()).request('/api/no-such-route');

  expect(response.status).toBe(404);
  expect(await response.text()).not.toContain('Entry page');
});

test('a missing built file returns 404, not the entry page', async () => {
  const response = await (await createAppWithWebFiles()).request('/assets/from-an-old-deploy.js');

  expect(response.status).toBe(404);
  expect(await response.text()).not.toContain('Entry page');
});

test.each(['/', '/release-groups/some-id'])(
  'browsers check for a new entry page before reusing %s',
  async (path) => {
    const response = await (await createAppWithWebFiles()).request(path);

    expect(response.headers.get('cache-control')).toBe('no-cache');
  },
);

test.each(['/assets/large.js', '/assets/large.css', '/api/openapi.json'])(
  '%s is gzipped only for a client that accepts gzip, with the same content',
  async (path) => {
    const appWithWebFiles = await createAppWithWebFiles();

    const plain = await appWithWebFiles.request(path);
    expect(plain.status).toBe(200);
    expect(plain.headers.get('content-encoding')).toBeNull();
    const plainBody = Buffer.from(await plain.arrayBuffer());

    const gzipped = await appWithWebFiles.request(path, {
      headers: { 'Accept-Encoding': 'gzip' },
    });
    expect(gzipped.status).toBe(200);
    expect(gzipped.headers.get('content-encoding')).toBe('gzip');
    const gzippedBody = Buffer.from(await gzipped.arrayBuffer());
    expect(gzippedBody.length).toBeLessThan(plainBody.length);
    expect(gunzipSync(gzippedBody).equals(plainBody)).toBe(true);

    // Without this header, a cache could serve the gzipped version to a client that can't read it.
    expect(plain.headers.get('vary')).toBe('Accept-Encoding');
    expect(gzipped.headers.get('vary')).toBe('Accept-Encoding');
  },
);
