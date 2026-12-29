import type { Server } from 'node:http';
import { Server as TcpServer, type Socket } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import { serve, type Http2Bindings, type HttpBindings } from '@hono/node-server';

type Connection = HttpBindings | Http2Bindings;
type Fetch = (request: Request, connection: Connection) => Response | Promise<Response>;

// Must be longer than the router's own idle limit. Otherwise Node can close a connection just as
// the router reuses it, and the visitor gets a 503 (issue #162). The router's limit is unknown.
// We assume 1 hour, Envoy's default.
const IDLE_LIMIT_MS = 65 * 60 * 1000;

/**
 * `stop` keeps taking requests for `delayMs`, and closes each connection after its response.
 * Then it takes no new connections and lets each request in progress finish.
 * It resolves once every connection is closed.
 */
export function startServer(fetch: Fetch, port: number) {
  let stopping = false;
  const idleSockets = new Set<Socket>();

  const server = serve(
    {
      port,
      serverOptions: { keepAliveTimeout: IDLE_LIMIT_MS },
      fetch: async (request, connection) => {
        const response = await fetch(request, connection);
        // Tells the client or proxy to send its next request elsewhere.
        if (stopping) response.headers.set('Connection', 'close');
        return response;
      },
    },
    (address) => console.log(`API listening on port ${address.port}`),
    // `serve` creates an HTTP/1 server unless told otherwise.
  ) as Server;

  server.on('connection', (socket) => {
    idleSockets.add(socket);
    socket.once('close', () => idleSockets.delete(socket));
  });
  server.on('request', ({ socket }, response) => {
    idleSockets.delete(socket);
    // `finish` comes after the last byte has left Node, even for a slow client.
    response.once('finish', () => {
      if (stopping) socket.destroySoon();
      else idleSockets.add(socket);
    });
  });

  const stop = async (delayMs: number) => {
    stopping = true;
    await wait(delayMs);
    await new Promise<void>((resolve) => {
      // Not `server.close()`: it also destroys connections that Node calls idle. Those include
      // a slow client that has not received its whole response yet.
      TcpServer.prototype.close.call(server, () => resolve());
      for (const socket of idleSockets) socket.destroySoon();
    });
  };
  return { stop };
}
