import { randomInt } from 'node:crypto';
import { once } from 'node:events';
import { Agent, get } from 'node:http';
import { expect, onTestFinished, test } from 'vitest';
import { startServer } from './server.ts';

test('a slow client gets its whole response after the server is told to stop', async () => {
  // Larger than the system's network buffers, so most of it waits in Node for the client.
  const body = 'x'.repeat(20_000_000);
  const port = randomInt(20_000, 30_000);
  const { stop } = startServer(() => new Response(body), port);
  const response = await fetch(`http://127.0.0.1:${port}`);

  const stopped = stop(0);

  expect((await response.text()).length).toBe(body.length);
  await stopped;
});

test('an idle connection stays open longer than a router keeps it', async () => {
  const port = randomInt(20_000, 30_000);
  const { stop } = startServer(() => new Response('ok'), port);
  onTestFinished(() => stop(0));

  const response = await fetch(`http://127.0.0.1:${port}`);
  await response.text();

  // The server announces its idle limit in seconds. We assume the router uses Envoy's default, 1 hour.
  const idleSeconds = Number(/timeout=(\d+)/.exec(response.headers.get('keep-alive') ?? '')?.[1]);
  expect(idleSeconds).toBeGreaterThan(3600);
});

test('an idle connection does not hold up the stop', async () => {
  const port = randomInt(20_000, 30_000);
  const { stop } = startServer(() => new Response('ok'), port);
  const agent = new Agent({ keepAlive: true });
  onTestFinished(() => agent.destroy());
  const [response] = await once(get({ port, host: '127.0.0.1', agent }), 'response');
  await once(response.resume(), 'end');

  const stoppedAt = performance.now();
  await stop(0);

  expect(performance.now() - stoppedAt).toBeLessThan(1000);
});
