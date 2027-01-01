import { once } from 'node:events';
import { createServer as createHttpServer } from 'node:http';
import { connect, createServer, type AddressInfo, type Socket } from 'node:net';
import { buffer } from 'node:stream/consumers';
import { gunzipSync } from 'node:zlib';
import { onTestFinished } from 'vitest';

/** Passes traffic to the real database, but holds each query with this text until `release()`. */
export async function startSlowDatabase(databaseUrl: string, heldText: string) {
  const queryHeld = Promise.withResolvers<void>();
  const released = Promise.withResolvers<void>();
  const { hostname, port } = new URL(databaseUrl);
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    const database = connect(Number(port), hostname);
    // A killed API resets its connection.
    socket.on('error', () => database.destroy());
    socket.on('close', () => database.destroy());
    socket.on('data', async (chunk) => {
      if (chunk.includes(heldText)) {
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
  const cutConnections = () => {
    for (const socket of sockets) socket.destroy();
  };
  return {
    url: url.href,
    queryHeld: queryHeld.promise,
    release: released.resolve,
    cutConnections,
  };
}

/** Accepts what the API sends to Sentry, and keeps it as text. A silent one never answers. */
export async function startFakeSentry({ silent = false } = {}) {
  const received: string[] = [];
  const server = createHttpServer(async (request, response) => {
    const body = await buffer(request);
    const isGzipped = request.headers['content-encoding'] === 'gzip';
    received.push((isGzipped ? gunzipSync(body) : body).toString());
    if (!silent) response.end('{}');
  });
  onTestFinished(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const { port } = server.address() as AddressInfo;
  return { dsn: `http://public@127.0.0.1:${port}/1`, received: () => received.join('\n') };
}
