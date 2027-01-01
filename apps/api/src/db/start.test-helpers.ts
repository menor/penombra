// Runs apps/api/start.sh, the container's start command, on databases of its own. It lives in
// src/db/ because only this folder may touch the database
// (docs/adr/0011-api-modules-by-feature-with-enforced-boundaries.md).
import { spawn } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { sql } from 'kysely';
import { onTestFinished } from 'vitest';
import { parseConfig } from '../config.ts';
import { writeCatalogueFolder } from '../../import/write-catalogue-folder.ts';
import { CATALOGUE_TABLES, tableFile, type CatalogueTable } from '../catalogue-summary.ts';
import { createDatabase, type Database } from './client.ts';

const config = parseConfig(process.env);
const { databaseUrl } = config;
export const fixtureFolder = config.catalogueFolder;

/** A new, empty database, dropped after the test. */
export async function createEmptyDatabase() {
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
export async function start(
  apiDatabaseUrl: string,
  catalogueFolder = fixtureFolder,
  settings: NodeJS.ProcessEnv = {},
) {
  // Below the range that systems hand out, so a clash is unlikely.
  const port = randomInt(20_000, 30_000);
  const api = spawn('sh', ['start.sh'], {
    cwd: new URL('../..', import.meta.url),
    env: {
      ...process.env,
      ...settings,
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
  /** Resolves once the process has exited. Skips the 3 seconds of a graceful stop. */
  const stop = async () => {
    api.kill('SIGKILL');
    await exited;
  };
  return { exitCode, log: () => log, url: `http://127.0.0.1:${port}`, stop };
}

/** A database that the start command has already prepared once. */
export async function createPreparedDatabase() {
  const database = await createEmptyDatabase();
  await (await start(database.url)).stop();
  return database;
}

/** Every row of every catalogue table, with its version. Each write gives a row a new xmin. */
export async function readRows(db: Database) {
  const tables: Partial<Record<CatalogueTable, { version: string; content: string }[]>> = {};
  for (const table of CATALOGUE_TABLES) {
    const { rows } = await sql<{ version: string; content: string }>`
      select xmin::text as version, row_data::text as content from ${sql.table(table)} row_data
      order by content`.execute(db);
    tables[table] = rows;
  }
  return tables;
}

export const SYNTHETIC_RELEASE_GROUP = '00000000-0000-4000-8000-000000000001';

/** Another catalogue: 1 synthetic release group in the format of the fixture, plus `extraLines`. */
export async function createSyntheticCatalogue(
  extraLines: Partial<Record<CatalogueTable, string>> = {},
) {
  const folder = await mkdtemp(path.join(tmpdir(), 'start-test-'));
  onTestFinished(() => rm(folder, { recursive: true }));
  const lines: Partial<Record<CatalogueTable, string[]>> = {};
  for (const table of CATALOGUE_TABLES) {
    const content = gunzipSync(await readFile(path.join(fixtureFolder, tableFile(table))));
    lines[table] = content.toString().split('\n').slice(0, 1);
    const extraLine = extraLines[table];
    if (extraLine) lines[table].push(extraLine);
  }
  lines.release_group?.push(
    [SYNTHETIC_RELEASE_GROUP, 'Synthetic', 'Nobody', 1984, '\\N', '\\N', '{}', '\\N'].join('\t'),
  );
  await writeCatalogueFolder(folder, '20260101-000000', lines as Record<CatalogueTable, string[]>);
  return folder;
}
