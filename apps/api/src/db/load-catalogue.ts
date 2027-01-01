// How and why: docs/adr/0017-ship-the-catalogue-in-the-image.md
import { createReadStream } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import { Client } from 'pg';
import { from as copyFrom } from 'pg-copy-streams';
import { checkTables, readSummary } from '../catalogue-folder.ts';
import {
  CATALOGUE_TABLES,
  SUMMARY_FILE,
  tableFile,
  type CatalogueSummary,
} from '../catalogue-summary.ts';

/** Any number works, as long as every loader uses the same one. */
const LOAD_LOCK = 151;

/**
 * Makes the database hold the catalogue in this folder. Returns false when it already did.
 * All or nothing: if it throws, the database keeps the catalogue it had.
 */
export async function loadCatalogue(databaseUrl: string, folder: string): Promise<boolean> {
  const { summary, identity } = await readSummary(path.join(folder, SUMMARY_FILE));
  const client = new Client({ connectionString: databaseUrl, connectionTimeoutMillis: 5000 });
  // Without a listener, a lost connection crashes the process. With one, the next query throws.
  client.on('error', (error) => console.error('Lost the database connection:', error));
  await client.connect();
  try {
    await client.query('begin');
    // A second container waits here. It then finds the catalogue of the first one.
    await client.query('select pg_advisory_xact_lock($1)', [LOAD_LOCK]);
    const loaded = await client.query('select from loaded_catalogue where identity = $1', [
      identity,
    ]);
    if (loaded.rowCount) return false;
    await replaceRows(client, folder, summary);
    await client.query('insert into loaded_catalogue (identity, dump_date) values ($1, $2)', [
      identity,
      summary.dumpDate,
    ]);
    await client.query('commit');
    return true;
  } finally {
    // Without a commit, this rolls back.
    await client.end();
  }
}

async function replaceRows(client: Client, folder: string, summary: CatalogueSummary) {
  await checkTables(folder, summary);
  // Never `truncate`: it makes readers wait until the load ends (ADR 0018).
  await client.query('delete from loaded_catalogue');
  for (const table of CATALOGUE_TABLES.toReversed()) await client.query(`delete from ${table}`);
  for (const table of CATALOGUE_TABLES) {
    // `header match` stops the load when the columns of the file and the table differ.
    const copy = client.query(copyFrom(`copy ${table} from stdin (header match)`));
    await pipeline(createReadStream(path.join(folder, tableFile(table))), createGunzip(), copy);
    const { rows } = await client.query<{ count: number }>(
      `select count(*)::integer as count from ${table}`,
    );
    const expected = summary.tables[table].rows;
    if (rows[0]?.count !== expected) {
      throw new Error(`${table} has ${rows[0]?.count} rows, but ${SUMMARY_FILE} says ${expected}`);
    }
  }
}
