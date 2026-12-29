import { spawn } from 'node:child_process';
import { randomInt } from 'node:crypto';
import { once } from 'node:events';
import { createServer as createHttpServer } from 'node:http';
import { connect, createServer, type AddressInfo } from 'node:net';
import { buffer } from 'node:stream/consumers';
import { setTimeout as wait } from 'node:timers/promises';
import { gunzipSync } from 'node:zlib';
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

/** Accepts what the API sends to Sentry, and keeps it as text. */
async function startFakeSentry() {
  const received: string[] = [];
  const server = createHttpServer(async (request, response) => {
    const body = await buffer(request);
    const isGzipped = request.headers['content-encoding'] === 'gzip';
    received.push((isGzipped ? gunzipSync(body) : body).toString());
    response.end('{}');
  });
  onTestFinished(() => void server.close());
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const { port } = server.address() as AddressInfo;
  return { dsn: `http://public@127.0.0.1:${port}/1`, received: () => received.join('\n') };
}

/** Runs the API in its own process, as a host does. Resolves once it listens. */
async function startApi(settings: NodeJS.ProcessEnv) {
  // Below the range that systems hand out, so a clash is unlikely.
  const port = randomInt(20_000, 30_000);
  const api = spawn(process.execPath, ['src/index.ts'], {
    cwd: new URL('..', import.meta.url),
    env: { ...process.env, ...settings, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  onTestFinished(() => void api.kill('SIGKILL'));
  const exitCode = once(api, 'exit').then(([code]) => code as number | null);
  await once(api.stdout, 'data');
  return { url: `http://127.0.0.1:${port}`, stop: () => api.kill('SIGTERM'), exitCode };
}

test('a request sent 1 second after SIGTERM gets its full response, then the API exits', async () => {
  const api = await startApi({});
  const stoppedAt = performance.now();
  api.stop();
  await wait(1000);

  // A router can keep sending requests for a moment after the host stops the API.
  const response = await fetch(api.url + releaseGroupPath);

  expect(await response.json()).toMatchObject({ title: 'Everyday Is Kill' });
  // Moves a router off this connection before the API closes it.
  expect(response.headers.get('connection')).toBe('close');
  expect(await api.exitCode).toBe(0);
  expect(performance.now() - stoppedAt).toBeLessThan(10_000);
});

test('a request in progress at SIGTERM gets its full response, then the API exits', async () => {
  const database = await startSlowDatabase();
  const api = await startApi({ DATABASE_URL: database.url });
  const pending = fetch(api.url + releaseGroupPath);
  await database.queryHeld;

  api.stop();
  // After a delay, the API takes no new requests while it finishes the old one.
  await vi.waitFor(() => expect(fetch(`${api.url}/api/openapi.json`)).rejects.toThrow(), 5000);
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
  const api = await startApi({ DATABASE_URL: database.url });
  const cutOff = expect(fetch(api.url + releaseGroupPath)).rejects.toThrow();
  await database.queryHeld;

  const stoppedAt = performance.now();
  api.stop();

  // Not 0, so a host's logs show that a request was cut off.
  expect(await api.exitCode).toBe(1);
  expect(performance.now() - stoppedAt).toBeLessThan(10_000);
  await cutOff;
}, 15_000);

/** Sends enough requests that a 10% sample cannot miss them all: the odds are 1 in 10^9. */
async function sendManyRequests(url: string, headers: Record<string, string>) {
  // In batches: macOS resets connections when more than 128 wait to be accepted.
  for (let batch = 0; batch < 4; batch++) {
    const requests = Array.from({ length: 50 }, () => fetch(url, { headers }));
    for (const response of await Promise.all(requests)) await response.text();
  }
}

test('an error reaches Sentry with its release, even just before a stop', async () => {
  const sentry = await startFakeSentry();
  const api = await startApi({
    SENTRY_DSN: sentry.dsn,
    RELEASE: 'abc123',
    TEST_ERROR_SECRET: 'open-sesame',
  });

  const response = await fetch(`${api.url}/api/test-error`, {
    method: 'POST',
    headers: { 'X-Test-Error-Secret': 'open-sesame' },
  });
  expect(response.status).toBe(500);
  api.stop();
  expect(await api.exitCode).toBe(0);

  expect(sentry.received()).toContain('Test error, raised on purpose');
  expect(sentry.received()).toContain('"release":"abc123"');
});

test('Sentry gets traces for some requests, and a caller cannot ask for more', async () => {
  const sentry = await startFakeSentry();
  const api = await startApi({ SENTRY_DSN: sentry.dsn });

  // The last digit asks for a trace of every request.
  await sendManyRequests(`${api.url}/api/no-such-route`, {
    'Sentry-Trace': `${'a'.repeat(32)}-${'b'.repeat(16)}-1`,
  });
  api.stop();
  await api.exitCode;

  const traces = sentry.received().match(/"is_segment":true/g) ?? [];
  expect(traces.length).toBeGreaterThan(0);
  // 10% of 200 is 20. The odds of 60 or more by chance are under 1 in 10^9.
  expect(traces.length).toBeLessThan(60);
});

test('Sentry gets no personal data from a request', async () => {
  const sentry = await startFakeSentry();
  const api = await startApi({ SENTRY_DSN: sentry.dsn, TEST_ERROR_SECRET: 'open-sesame' });
  const personalData = {
    ip: '203.0.113.7',
    cookie: 'session-of-a-member',
    email: 'member@example.com',
    listText: 'Night drive 2',
    secret: 'open-sesame',
  };
  const query = `?list=${encodeURIComponent(personalData.listText)}`;
  const headers = {
    'X-Test-Error-Secret': personalData.secret,
    'X-Forwarded-For': personalData.ip,
    Cookie: `session=${personalData.cookie}`,
  };

  await fetch(`${api.url}/api/test-error${query}`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: personalData.email, name: personalData.listText }),
  });
  await sendManyRequests(`${api.url}/api/no-such-route${query}`, headers);
  api.stop();
  await api.exitCode;

  // Proves that an error and a trace arrived, so the checks below mean something.
  expect(sentry.received()).toContain('Test error, raised on purpose');
  expect(sentry.received()).toContain('"is_segment":true');
  for (const value of Object.values(personalData)) {
    expect(sentry.received()).not.toContain(value);
    expect(sentry.received()).not.toContain(encodeURIComponent(value));
  }
  expect(sentry.received()).not.toContain('client.address');
});
