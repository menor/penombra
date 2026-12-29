import { randomInt } from 'node:crypto';
import { expect, test } from 'vitest';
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
