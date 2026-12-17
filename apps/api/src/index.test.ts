import { spawn } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { once } from 'node:events';
import { connect, createServer, type AddressInfo } from 'node:net';
import { expect, onTestFinished, test, vi } from 'vitest';
import { parseConfig } from './config.ts';

const { databaseUrl } = parseConfig(process.env);
const releaseGroupPath = '/api/release-groups/0713c531-8d14-4fd2-98ec-39da40c7190c';

/** Passes traffic to the real database, but holds each release group query until `release()`. */
async function startSlowDatabase() {
  const queryHeld = Promise.withResolvers<void>();
  const released = Promise.withResolvers<void>();
  const { hostname, port } = new URL(databaseUrl);
  const server = createServer((socket) => {
    const database = connect(Number(port), hostname);
    // A killed API resets its connection.
    socket.on('error', () => database.destroy());
    socket.on('close', () => database.destroy());
    socket.on('data', async (chunk) => {
      if (chunk.includes('release_group')) {
        queryHeld.resolve();
        await released.promise;
      }
      database.write(chunk);
    });
    database.pipe(socket);
  });
  onTestFinished(() => void server.close());
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const url = new URL(databaseUrl);
  url.host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { url: url.href, queryHeld: queryHeld.promise, release: released.resolve };
}

/** Runs the API in its own process, as a host does. Resolves once it listens. */
async function startApi(apiDatabaseUrl: string) {
  // Below the range that systems hand out, so a clash is unlikely.
  const port = randomInt(20_000, 30_000);
  const api = spawn(process.execPath, ['src/index.ts'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, DATABASE_URL: apiDatabaseUrl, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  onTestFinished(() => void api.kill('SIGKILL'));
  const exitCode = once(api, 'exit').then(([code]) => code as number | null);
  await once(api.stdout, 'data');
  return { url: `http://127.0.0.1:${port}`, stop: () => api.kill('SIGTERM'), exitCode };
}

test('a request in progress at SIGTERM gets its full response, then the API exits', async () => {
  const database = await startSlowDatabase();
  const api = await startApi(database.url);
  const pending = fetch(api.url + releaseGroupPath);
  await database.queryHeld;

  api.stop();
  // The API takes no new requests while it finishes the old one.
  await vi.waitFor(() => expect(fetch(`${api.url}/api/openapi.json`)).rejects.toThrow());
  database.release();

  const response = await pending;
  expect(await response.json()).toMatchObject({ title: 'Everyday Is Kill' });
  // Tells a client or proxy to send its next request elsewhere.
  expect(response.headers.get('connection')).toBe('close');
  const answeredAt = performance.now();
  expect(await api.exitCode).toBe(0);
  // The client keeps its connection open for more requests. The API does not wait for it.
  expect(performance.now() - answeredAt).toBeLessThan(1000);
});

test('a request that never finishes cannot hold the API open for 10 seconds', async () => {
  const database = await startSlowDatabase();
  const api = await startApi(database.url);
  const cutOff = expect(fetch(api.url + releaseGroupPath)).rejects.toThrow();
  await database.queryHeld;

  const stoppedAt = performance.now();
  api.stop();

  // Not 0, so a host's logs show that a request was cut off.
  expect(await api.exitCode).toBe(1);
  expect(performance.now() - stoppedAt).toBeLessThan(10_000);
  await cutOff;
}, 15_000);
