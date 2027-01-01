import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { Client } from 'pg';

const START_TIMEOUT_MS = 60_000;

async function docker(...args: string[]) {
  const { stdout } = await promisify(execFile)('docker', args);
  return stdout.trim();
}

/**
 * Starts an empty PostgreSQL 18 in its own container, away from the development database.
 * Disposing of it removes the container and its data.
 */
export async function startTemporaryDatabase(outputFolder: string) {
  // The same output folder gives the same name, so a run finds what a killed one left behind.
  const id = createHash('sha256').update(outputFolder).digest('hex').slice(0, 12);
  const name = `penombra-import-${id}`;
  const remove = () => docker('rm', '--force', '--volumes', name);
  await remove();
  console.log(`Container: ${name}`);
  try {
    await docker(
      'run',
      '--detach',
      `--name=${name}`,
      // Reachable from this machine only, on any free port.
      '--publish=127.0.0.1::5432',
      '--env=POSTGRES_HOST_AUTH_METHOD=trust',
      // Sorts by code point, so row order never depends on a language.
      '--env=POSTGRES_INITDB_ARGS=--locale-provider=builtin --builtin-locale=C.UTF-8',
      // Parallel queries share memory here. Docker's default of 64 MB is too small for them.
      '--shm-size=1g',
      'postgres:18',
      // The data is thrown away, so it doesn't have to survive a crash.
      '-cfsync=off',
    );
    const address = await docker('port', name, '5432/tcp');
    const client = await connect(`postgres://postgres@${address}/postgres`);
    return {
      client,
      async [Symbol.asyncDispose]() {
        await client.end();
        await remove();
      },
    };
  } catch (error) {
    await remove();
    throw error;
  }
}

/** Retries until PostgreSQL accepts connections. */
async function connect(connectionString: string) {
  const deadline = Date.now() + START_TIMEOUT_MS;
  for (;;) {
    const client = new Client({ connectionString });
    // A lost connection also rejects the running query, and that stops the run. Without a listener,
    // this event ends the process at once, and the unpacked tables stay on the disk.
    client.on('error', () => {});
    try {
      await client.connect();
      return client;
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await sleep(200);
    }
  }
}
