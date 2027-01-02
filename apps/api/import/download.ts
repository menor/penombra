import { existsSync } from 'node:fs';
import { open, rename } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';

const MAX_ATTEMPTS = 7;

/** HTTP 429 or 5xx. MusicBrainz answers 503 to more than 4 connections. */
class ServerTrouble extends Error {}

/**
 * Downloads 1 file over 1 connection. Resumes a partial download, also from an earlier run.
 * After a dropped connection, a 429 or a 5xx it waits `retryMs`, then twice as long each time.
 */
export async function downloadFile(url: string, target: string, retryMs: number) {
  if (existsSync(target)) return;
  const partial = `${target}.part`;
  for (let attempt = 1; ; attempt++) {
    try {
      await downloadRest(url, partial);
      break;
    } catch (error) {
      if (!isTemporary(error)) throw error;
      if (attempt === MAX_ATTEMPTS) {
        throw new Error(`${url}: gave up after ${attempt} attempts`, {
          cause: error,
        });
      }
      const wait = retryMs * 2 ** (attempt - 1);
      console.log(`${url}: ${causeMessage(error)}. Next try in ${wait / 1000} s`);
      await sleep(wait);
    }
  }
  // The final name appears only once the file is complete.
  await rename(partial, target);
}

async function downloadRest(url: string, partial: string) {
  await using file = await open(partial, 'a');
  const { size } = await file.stat();
  const headers = new Headers({ 'User-Agent': 'penombra-import' });
  if (size > 0) headers.set('Range', `bytes=${size}-`);
  const response = await fetch(url, { headers });
  // Nothing is left to send: an earlier run stopped after the last byte.
  if (response.status === 416) return;
  if (response.status === 429 || response.status >= 500) {
    // Frees the connection, so the retries never add up to more than 1.
    await response.body?.cancel();
    throw new ServerTrouble(`HTTP ${response.status}`);
  }
  if (!response.ok || !response.body) throw new Error(`${url}: HTTP ${response.status}`);
  // Without a 206, the server sends the whole file.
  if (response.status !== 206) await file.truncate();
  for await (const chunk of response.body) await file.appendFile(chunk);
}

/** `fetch` throws a TypeError when the connection fails, before or during the body. */
const isTemporary = (error: unknown) =>
  error instanceof TypeError || error instanceof ServerTrouble;

function causeMessage(error: unknown) {
  if (!(error instanceof Error)) return String(error);
  return error.cause instanceof Error ? error.cause.message : error.message;
}
