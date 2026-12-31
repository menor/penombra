// Hand-run only: `pnpm catalogue:import <dump date>`. Turns a MusicBrainz dump into catalogue files.
// How and why: docs/adr/0016-import-with-sql-in-a-temporary-database.md
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { from as copyFrom } from 'pg-copy-streams';
import { checkOutputFolder, writeCatalogueFiles } from './catalogue-files.ts';
import { downloadDump, RAW_TABLES, unpackDump, verifyDump } from './dump.ts';
import { loadExceptions, readExceptions } from './exceptions.ts';
import { parseSettings } from './settings.ts';
import { startTemporaryDatabase } from './temporary-database.ts';

/** Logs the start of a step, then its duration. */
async function step<T>(name: string, run: () => Promise<T>): Promise<T> {
  console.log(`${name}...`);
  const startedAt = performance.now();
  const result = await run();
  console.log(`${name}: ${((performance.now() - startedAt) / 1000).toFixed(1)} s`);
  return result;
}

const readSql = (file: string) => readFile(new URL(file, import.meta.url), 'utf8');

const settings = parseSettings(process.argv[2], process.env);
// First, because the other steps take long.
checkOutputFolder(settings);
const exceptions = await readExceptions(settings);
await step('Download the dump', () => downloadDump(settings));
await step('Check the archives', () => verifyDump(settings));
await using unpacked = await step('Unpack the tables', () => unpackDump(settings));
await using database = await step('Start a temporary database', () =>
  startTemporaryDatabase(settings.outputFolder),
);
const { client } = database;
await step('Load the tables', async () => {
  await client.query(await readSql('raw-tables.sql'));
  for (const table of RAW_TABLES) {
    const rows = client.query(copyFrom(`copy ${table} from stdin`));
    await pipeline(createReadStream(unpacked.pathOf(table)), rows);
  }
});
await step('Pick the catalogue', async () => {
  await loadExceptions(client, exceptions);
  await client.query(await readSql('pick-catalogue.sql'));
  await client.query(await readSql('catalogue-facts.sql'));
  await client.query(await readSql('artist-facts.sql'));
  await client.query(await readSql('tag-facts.sql'));
  await client.query(await readSql('link-facts.sql'));
  await client.query(await readSql('redirects.sql'));
});
const summary = await step('Write the files', () => writeCatalogueFiles(client, settings));

console.table(
  Object.fromEntries(Object.entries(summary.tables).map(([table, { rows }]) => [table, { rows }])),
);
console.log(`Done: ${settings.outputFolder}`);
