import { spawn } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { sql } from 'kysely';
import { expect, onTestFinished, test } from 'vitest';
import { parseConfig } from '../config.ts';
import { createDatabase, type Database } from './client.ts';

// Tests apps/api/start.sh, the container's start command. It lives in src/db/ because only
// this folder may touch the database (docs/adr/0011-api-modules-by-feature-with-enforced-boundaries.md).

const { databaseUrl } = parseConfig(process.env);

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
async function start(apiDatabaseUrl: string) {
  // Below the range that systems hand out, so a clash is unlikely.
  const port = randomInt(20_000, 30_000);
  const api = spawn('sh', ['start.sh'], {
    cwd: new URL('../..', import.meta.url),
    env: { ...process.env, DATABASE_URL: apiDatabaseUrl, PORT: String(port) },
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

test('on an empty database, it creates the tables and loads the fixture, then listens', async () => {
  const database = await createEmptyDatabase();

  const api = await start(database.url);

  expect(api.exitCode).toBeNull();
  expect(api.log()).toMatch(/Migrated: 0001_create_release_group\.sql\n/);
  expect(api.log()).toMatch(/Loaded 20 release groups/);
  // The log order shows that the API listened only after both steps.
  expect(api.log().indexOf('Loaded')).toBeLessThan(api.log().indexOf('API listening'));
  const response = await fetch(
    `${api.url}/api/release-groups/0713c531-8d14-4fd2-98ec-39da40c7190c`,
  );
  expect(await response.json()).toMatchObject({ title: 'Everyday Is Kill' });
});

test('a restart on a prepared database succeeds and changes no rows', async () => {
  const database = await createPreparedDatabase();
  // Each write gives a row a new xmin, even when its values stay the same.
  const rowVersions = () =>
    sql<{ mbid: string; xmin: string }>`select mbid, xmin from release_group order by mbid`
      .execute(database.db)
      .then(({ rows }) => rows);
  const before = await rowVersions();

  const second = await start(database.url);

  expect(second.exitCode).toBeNull();
  expect(second.log()).toMatch(/Already up to date/);
  expect(await rowVersions()).toEqual(before);
});

async function refuseAllRows(db: Database) {
  await sql`delete from release_group`.execute(db);
  await sql`alter table release_group add constraint refuse_all check (false)`.execute(db);
}

test.for([
  {
    step: 'a migration',
    async createBrokenDatabase() {
      const database = await createEmptyDatabase();
      // 0001 creates this table, so it fails.
      await sql`create table release_group (mbid uuid)`.execute(database.db);
      return database;
    },
    error: /relation "release_group" already exists/,
  },
  {
    step: 'the fixture',
    async createBrokenDatabase() {
      const database = await createPreparedDatabase();
      await refuseAllRows(database.db);
      return database;
    },
    error: /violates check constraint "refuse_all"/,
  },
])(
  'if $step fails, it logs the error and exits with an error, never listening',
  async ({ createBrokenDatabase, error }) => {
    const database = await createBrokenDatabase();

    const api = await start(database.url);

    expect(api.exitCode).not.toBe(0);
    expect(api.exitCode).not.toBeNull();
    expect(api.log()).toMatch(error);
    expect(api.log()).not.toMatch(/API listening/);
  },
);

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
