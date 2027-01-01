import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { sql } from 'kysely';
import { expect, test } from 'vitest';
import { CATALOGUE_TABLES, tableFile } from '../catalogue-summary.ts';
import {
  createEmptyDatabase,
  createPreparedDatabase,
  createSyntheticCatalogue,
  readRows,
  start,
  SYNTHETIC_RELEASE_GROUP,
} from './start.test-helpers.ts';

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
