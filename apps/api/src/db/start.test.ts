import { spawn } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { sql } from 'kysely';
import { expect, onTestFinished, test } from 'vitest';
import { parseConfig } from '../config.ts';
import { writeCatalogueFolder } from '../../import/write-catalogue-folder.ts';
import { CATALOGUE_TABLES, tableFile, type CatalogueTable } from '../catalogue-summary.ts';
import { createDatabase, type Database } from './client.ts';

// Tests apps/api/start.sh, the container's start command. It lives in src/db/ because only
// this folder may touch the database (docs/adr/0011-api-modules-by-feature-with-enforced-boundaries.md).

const { databaseUrl, catalogueFolder: fixtureFolder } = parseConfig(process.env);

/** A new, empty database, dropped after the test. */
async function createEmptyDatabase() {
  const name = `start_test_${randomUUID().replaceAll('-', '')}`;
  const admin = createDatabase(databaseUrl);
  await sql`create database ${sql.id(name)}`.execute(admin);
  const url = new URL(databaseUrl);
  url.pathname = `/${name}`;
  const db = createDatabase(url.href);
  onTestFinished(async () => {
    await db.destroy();
    await sql`drop database ${sql.id(name)} with (force)`.execute(admin);
    await admin.destroy();
  });
  return { url: url.href, db };
}

/** Runs the container's start command. Resolves when it listens or exits. */
async function start(apiDatabaseUrl: string, catalogueFolder = fixtureFolder) {
  // Below the range that systems hand out, so a clash is unlikely.
  const port = randomInt(20_000, 30_000);
  const api = spawn('sh', ['start.sh'], {
    cwd: new URL('../..', import.meta.url),
    env: {
      ...process.env,
      DATABASE_URL: apiDatabaseUrl,
      PORT: String(port),
      CATALOGUE_FOLDER: catalogueFolder,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  onTestFinished(() => void api.kill('SIGKILL'));
  let log = '';
  api.stdout.on('data', (chunk) => (log += chunk));
  api.stderr.on('data', (chunk) => (log += chunk));
  const exited = once(api, 'exit').then(() => api.exitCode);
  const listening = new Promise<null>((resolve) => {
    api.stdout.on('data', () => log.includes('API listening') && resolve(null));
  });
  const exitCode = await Promise.race([exited, listening]);
  /** Resolves once the process has exited and closed its database connections. */
  const stop = async () => {
    api.kill();
    await exited;
  };
  return { exitCode, log: () => log, url: `http://127.0.0.1:${port}`, stop };
}

/** A database that the start command has already prepared once. */
async function createPreparedDatabase() {
  const database = await createEmptyDatabase();
  await (await start(database.url)).stop();
  return database;
}

/** Every row of every catalogue table, with its version. Each write gives a row a new xmin. */
async function readRows(db: Database) {
  const tables: Partial<Record<CatalogueTable, { version: string; content: string }[]>> = {};
  for (const table of CATALOGUE_TABLES) {
    const { rows } = await sql<{ version: string; content: string }>`
      select xmin::text as version, row_data::text as content from ${sql.table(table)} row_data
      order by content`.execute(db);
    tables[table] = rows;
  }
  return tables;
}

const SYNTHETIC_RELEASE_GROUP = '00000000-0000-4000-8000-000000000001';

/** Another catalogue: 1 synthetic release group in the format of the fixture, and nothing else. */
async function createSyntheticCatalogue() {
  const folder = await mkdtemp(path.join(tmpdir(), 'start-test-'));
  onTestFinished(() => rm(folder, { recursive: true }));
  const lines: Partial<Record<CatalogueTable, string[]>> = {};
  for (const table of CATALOGUE_TABLES) {
    const content = gunzipSync(await readFile(path.join(fixtureFolder, tableFile(table))));
    lines[table] = content.toString().split('\n').slice(0, 1);
  }
  lines.release_group?.push(
    [SYNTHETIC_RELEASE_GROUP, 'Synthetic', 'Nobody', 1984, '\\N', '\\N', '{}', '\\N'].join('\t'),
  );
  await writeCatalogueFolder(folder, '20260101-000000', lines as Record<CatalogueTable, string[]>);
  return folder;
}

test('on an empty database, it creates the tables and loads the catalogue, then listens', async () => {
  const database = await createEmptyDatabase();

  const api = await start(database.url);

  expect(api.exitCode).toBeNull();
  expect(api.log()).toMatch(/Migrated: 0001_create_release_group\.sql, /);
  expect(api.log()).toMatch(/Loaded the catalogue .* in \d+\.\d s/);
  // The log order shows that the API listened only after both steps.
  expect(api.log().indexOf('Loaded')).toBeLessThan(api.log().indexOf('API listening'));
  const response = await fetch(
    `${api.url}/api/release-groups/0713c531-8d14-4fd2-98ec-39da40c7190c`,
  );
  expect(await response.json()).toMatchObject({ title: 'Everyday Is Kill' });
});

test('a restart with the same catalogue succeeds and changes no rows', async () => {
  const database = await createPreparedDatabase();
  const before = await readRows(database.db);

  const second = await start(database.url);

  expect(second.exitCode).toBeNull();
  expect(second.log()).toMatch(/Already up to date/);
  expect(second.log()).toMatch(/The database already holds the catalogue/);
  expect(await readRows(database.db)).toEqual(before);
});

test('another catalogue replaces the old one, with no leftover rows', async () => {
  const database = await createPreparedDatabase();

  const api = await start(database.url, await createSyntheticCatalogue());

  expect(api.exitCode).toBeNull();
  const rowCounts = Object.entries(await readRows(database.db)).map(([table, { length }]) => [
    table,
    length,
  ]);
  const empty = CATALOGUE_TABLES.map((table) => [table, 0]);
  expect(Object.fromEntries(rowCounts)).toEqual({
    ...Object.fromEntries(empty),
    release_group: 1,
  });
  const response = await fetch(`${api.url}/api/release-groups/${SYNTHETIC_RELEASE_GROUP}`);
  expect(await response.json()).toMatchObject({ title: 'Synthetic' });
});

test('if a migration fails, it logs the error and exits with an error, never listening', async () => {
  const database = await createEmptyDatabase();
  // 0001 creates this table, so it fails.
  await sql`create table release_group (mbid uuid)`.execute(database.db);

  const api = await start(database.url);

  expect(api.exitCode).toBeGreaterThan(0);
  expect(api.log()).toMatch(/relation "release_group" already exists/);
  expect(api.log()).not.toMatch(/API listening/);
});

test('if a catalogue file is damaged, it exits with an error and keeps the old rows', async () => {
  const database = await createPreparedDatabase();
  const before = await readRows(database.db);
  const catalogue = await createSyntheticCatalogue();
  await writeFile(path.join(catalogue, tableFile('redirect')), gzipSync('damaged\n'));

  const api = await start(database.url, catalogue);

  expect(api.exitCode).toBeGreaterThan(0);
  expect(api.log()).toMatch(/redirect\.tsv\.gz does not match its SHA-256/);
  expect(api.log()).not.toMatch(/API listening/);
  expect(await readRows(database.db)).toEqual(before);
});

test('an older version starts on a database that a newer version migrated', async () => {
  const database = await createPreparedDatabase();
  // A rollback: the database holds a migration that this version does not know.
  await sql`insert into kysely_migration values ('9999_from_a_newer_version.sql', '2026-12-18')`.execute(
    database.db,
  );

  const older = await start(database.url);

  expect(older.exitCode).toBeNull();
  expect(older.log()).toMatch(/Already up to date/);
});
