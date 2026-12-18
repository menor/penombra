import { spawn } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { sql } from 'kysely';
import { expect, onTestFinished, test } from 'vitest';
import { parseConfig } from '../config.ts';
import { createDatabase } from './client.ts';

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
  const exited = once(api, 'exit').then(([code]) => ({ exitCode: code as number | null }));
  const listening = new Promise<{ exitCode: null }>((resolve) => {
    api.stdout.on('data', () => log.includes('API listening') && resolve({ exitCode: null }));
  });
  const { exitCode } = await Promise.race([exited, listening]);
  return { exitCode, log: () => log, url: `http://127.0.0.1:${port}`, stop: () => api.kill() };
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
  const database = await createEmptyDatabase();
  // Each write gives a row a new xmin, even when its values stay the same.
  const rowVersions = () =>
    sql<{ mbid: string; xmin: string }>`select mbid, xmin from release_group order by mbid`
      .execute(database.db)
      .then(({ rows }) => rows);
  const first = await start(database.url);
  first.stop();
  const before = await rowVersions();

  const second = await start(database.url);

  expect(second.exitCode).toBeNull();
  expect(second.log()).toMatch(/Already up to date/);
  expect(await rowVersions()).toEqual(before);
});

test.for([
  {
    step: 'a migration',
    // 0001 creates this table, so it fails.
    breakDatabase: sql`create table release_group (mbid uuid)`,
    error: /relation "release_group" already exists/,
  },
  {
    step: 'the fixture',
    breakDatabase: sql`
      create table kysely_migration (name varchar(255) primary key, timestamp varchar(255) not null);
      insert into kysely_migration values ('0001_create_release_group.sql', '2026-12-18');
      create table release_group (mbid uuid primary key, title text, first_release_year integer,
        constraint refuse_all check (false))`,
    error: /violates check constraint "refuse_all"/,
  },
])(
  'if $step fails, it logs the error and exits with an error, never listening',
  async ({ breakDatabase, error }) => {
    const database = await createEmptyDatabase();
    await breakDatabase.execute(database.db);

    const api = await start(database.url);

    expect(api.exitCode).not.toBe(0);
    expect(api.exitCode).not.toBeNull();
    expect(api.log()).toMatch(error);
    expect(api.log()).not.toMatch(/API listening/);
  },
);

test('an older version starts on a database that a newer version migrated', async () => {
  const database = await createEmptyDatabase();
  const first = await start(database.url);
  first.stop();
  // A rollback: the database holds a migration that this version does not know.
  await sql`insert into kysely_migration values ('9999_from_a_newer_version.sql', '2026-12-18')`.execute(
    database.db,
  );

  const older = await start(database.url);

  expect(older.exitCode).toBeNull();
  expect(older.log()).toMatch(/Already up to date/);
});
