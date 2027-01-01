import { sql } from 'kysely';
import { expect, test, vi } from 'vitest';
import { startSlowDatabase } from '../stand-ins.test-helpers.ts';
import {
  createPreparedDatabase,
  createSyntheticCatalogue,
  start,
  SYNTHETIC_RELEASE_GROUP,
} from './start.test-helpers.ts';

// The start command while something else uses the same database.

const OLD_RELEASE_GROUP = '0713c531-8d14-4fd2-98ec-39da40c7190c';

test('2 containers that start together load the catalogue once', async () => {
  const database = await createPreparedDatabase();
  const catalogue = await createSyntheticCatalogue();
  const slowDatabase = await startSlowDatabase(database.url, 'commit');

  const startingFirst = start(slowDatabase.url, catalogue);
  await slowDatabase.queryHeld;
  const startingSecond = start(database.url, catalogue);
  // The second one waits for the first. Otherwise they might run one after the other.
  await vi.waitFor(async () => {
    const waiting = await sql`select from pg_stat_activity
      where datname = current_database() and wait_event_type = 'Lock'`.execute(database.db);
    expect(waiting.rows).toHaveLength(1);
  }, 10_000);
  slowDatabase.release();
  const [first, second] = await Promise.all([startingFirst, startingSecond]);

  expect(first.exitCode).toBeNull();
  expect(first.log()).toMatch(/Loaded the catalogue/);
  expect(second.exitCode).toBeNull();
  expect(second.log()).toMatch(/The database already holds the catalogue/);
});

test('a running API answers with the old catalogue until a load ends', async () => {
  const database = await createPreparedDatabase();
  const running = await start(database.url);
  const slowDatabase = await startSlowDatabase(database.url, 'commit');
  const getStatus = async (mbid: string) => {
    // Fails the test when the load makes readers wait, as `truncate` does.
    const signal = AbortSignal.timeout(3000);
    return (await fetch(`${running.url}/api/release-groups/${mbid}`, { signal })).status;
  };

  const starting = start(slowDatabase.url, await createSyntheticCatalogue());
  // Every row is replaced by now, but the transaction is still open.
  await slowDatabase.queryHeld;

  expect(await getStatus(OLD_RELEASE_GROUP)).toBe(200);
  expect(await getStatus(SYNTHETIC_RELEASE_GROUP)).toBe(404);

  slowDatabase.release();
  await starting;
  expect(await getStatus(OLD_RELEASE_GROUP)).toBe(404);
  expect(await getStatus(SYNTHETIC_RELEASE_GROUP)).toBe(200);
});
