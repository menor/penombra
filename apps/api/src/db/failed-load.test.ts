import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { CatalogueSummary, SUMMARY_FILE, tableFile } from '../catalogue-summary.ts';
import { startFakeSentry, startSlowDatabase } from '../stand-ins.test-helpers.ts';
import {
  createEmptyDatabase,
  createPreparedDatabase,
  createSyntheticCatalogue,
  fixtureFolder,
  readRows,
  start,
} from './start.test-helpers.ts';

// The start command when the catalogue doesn't load. The table it follows: docs/deploy.md

async function createCatalogueWithWrongChecksum() {
  const folder = await createSyntheticCatalogue();
  await writeFile(path.join(folder, tableFile('redirect')), gzipSync('damaged\n'));
  return folder;
}

async function createCatalogueWithWrongCount() {
  const folder = await createSyntheticCatalogue();
  const file = path.join(folder, SUMMARY_FILE);
  const summary = CatalogueSummary.parse(JSON.parse(await readFile(file, 'utf8')));
  summary.tables.release_group.rows = 2;
  await writeFile(file, JSON.stringify(summary));
  return folder;
}

/** An artist tag whose artist is in no file. The checksums and counts are right. */
const createCatalogueWithMissingReference = () =>
  createSyntheticCatalogue({
    tag: 'synthetic',
    artist_tag: ['00000000-0000-4000-8000-000000000002', 'synthetic', 1].join('\t'),
  });

/** The identity of a catalogue is the SHA-256 of its summary file. */
async function identityOf(folder: string) {
  const summary = await readFile(path.join(folder, SUMMARY_FILE));
  return createHash('sha256').update(summary).digest('hex');
}

test.each([
  {
    failure: 'a wrong checksum',
    createCatalogue: createCatalogueWithWrongChecksum,
    message: 'redirect.tsv.gz does not match its SHA-256',
  },
  {
    failure: 'a wrong count',
    createCatalogue: createCatalogueWithWrongCount,
    message: 'release_group.tsv.gz has 1 rows, but summary.json says 2',
  },
  {
    failure: 'a missing reference',
    createCatalogue: createCatalogueWithMissingReference,
    message: 'violates foreign key constraint',
  },
])(
  'after $failure, it tells Sentry and opens with the old catalogue',
  async ({ createCatalogue, message }) => {
    const database = await createPreparedDatabase();
    const before = await readRows(database.db);
    const sentry = await startFakeSentry();

    const api = await start(database.url, await createCatalogue(), {
      SENTRY_DSN: sentry.dsn,
      RELEASE: 'abc123',
    });

    expect(api.exitCode).toBeNull();
    expect(api.log()).toContain(message);
    expect(sentry.received()).toContain(message);
    expect(sentry.received()).toContain('"release":"abc123"');
    expect(await readRows(database.db)).toEqual(before);
    const health = await fetch(`${api.url}/api/health`);
    expect(health.status).toBe(200);
    expect(await health.json()).toMatchObject({ catalogue: await identityOf(fixtureFolder) });
  },
);

test('without an old catalogue, a failed load tells Sentry and exits with an error, never listening', async () => {
  const database = await createEmptyDatabase();
  const sentry = await startFakeSentry();

  const api = await start(database.url, await createCatalogueWithWrongChecksum(), {
    SENTRY_DSN: sentry.dsn,
  });

  expect(api.exitCode).toBeGreaterThan(0);
  expect(api.log()).not.toMatch(/API listening/);
  expect(sentry.received()).toContain('redirect.tsv.gz does not match its SHA-256');
});

test('after a lost connection halfway, it tells Sentry and opens with the old catalogue', async () => {
  const database = await createPreparedDatabase();
  const before = await readRows(database.db);
  const sentry = await startFakeSentry();
  const slowDatabase = await startSlowDatabase(database.url, 'commit');

  const starting = start(slowDatabase.url, await createSyntheticCatalogue(), {
    SENTRY_DSN: sentry.dsn,
  });
  await slowDatabase.queryHeld;
  slowDatabase.cutConnections();
  const api = await starting;

  expect(api.exitCode).toBeNull();
  expect(sentry.received()).toContain('Connection terminated unexpectedly');
  expect(await readRows(database.db)).toEqual(before);
});

test('when Sentry never answers, a failed load still opens with the old catalogue', async () => {
  const database = await createPreparedDatabase();
  const sentry = await startFakeSentry({ silent: true });

  const api = await start(database.url, await createCatalogueWithWrongChecksum(), {
    SENTRY_DSN: sentry.dsn,
  });

  expect(api.exitCode).toBeNull();
  expect(api.log()).toMatch(/Sentry may not have the error/);
});
