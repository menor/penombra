import { once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';
import { expect, test } from 'vitest';
import { createApp } from './app.ts';
import { parseConfig } from './config.ts';

test('building the app with a missing setting throws, naming the setting', () => {
  const { DATABASE_URL: _, ...withoutDatabaseUrl } = process.env;

  expect(() => createApp(parseConfig(withoutDatabaseUrl))).toThrow('DATABASE_URL');
});

const config = parseConfig(process.env);
const app = createApp(config);

test('a malformed MusicBrainz ID returns 400', async () => {
  const response = await app.request('/api/release-groups/not-a-musicbrainz-id');

  expect(response.status).toBe(400);
});

test('health returns 503 with the database unreachable', async () => {
  // Nothing listens on port 1.
  const databaseUrl = 'postgres://penombra@127.0.0.1:1/penombra';
  const response = await createApp({ ...config, databaseUrl }).request('/api/health');

  expect(response.status).toBe(503);
});

test('health returns 503 when the database accepts a connection, then goes silent', async () => {
  // PostgreSQL wire messages: AuthenticationOk, then ReadyForQuery. No query gets an answer.
  const handshake = Buffer.from([0x52, 0, 0, 0, 8, 0, 0, 0, 0, 0x5a, 0, 0, 0, 5, 0x49]);
  const server = createServer((socket) => socket.once('data', () => socket.write(handshake)));
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const { port } = server.address() as AddressInfo;

  const databaseUrl = `postgres://penombra@127.0.0.1:${port}/penombra`;
  const response = await createApp({ ...config, databaseUrl }).request('/api/health');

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
  const response = await app.request('/api/release-groups/4e6c0c0b-b89e-477d-b792-aa988822ed3a');

  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ title: 'T(h)ree', firstReleaseYear: null });
});

test('an unknown MusicBrainz ID returns 404', async () => {
  const response = await app.request('/api/release-groups/00000000-0000-4000-8000-000000000000');

  expect(response.status).toBe(404);
  // Hono also answers 404 for a missing route. This body comes only from the route.
  expect(await response.json()).toEqual({ error: 'Release group not found' });
});

test('health returns 200 with the database up', async () => {
  const response = await app.request('/api/health');

  expect(response.status).toBe(200);
});
