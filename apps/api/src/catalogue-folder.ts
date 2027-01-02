// Reads and checks a folder with catalogue files. Shared by the publish and download commands and the loader.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import {
  CATALOGUE_TABLES,
  CatalogueSummary,
  SUMMARY_FILE,
  tableFile,
  type CatalogueTable,
} from './catalogue-summary.ts';

export async function readSummary(file: string) {
  const content = await readFile(file);
  return {
    content,
    summary: CatalogueSummary.parse(JSON.parse(content.toString())),
    /** The catalogue's identity is the SHA-256 of its summary, byte for byte. */
    identity: createHash('sha256').update(content).digest('hex'),
  };
}

/** Throws if the content of a file differs from its row count or checksum in the summary. */
export async function checkTables(folder: string, { tables }: CatalogueSummary) {
  await Promise.all(CATALOGUE_TABLES.map((table) => checkTable(folder, table, tables[table])));
}

async function checkTable(
  folder: string,
  table: CatalogueTable,
  expected: CatalogueSummary['tables'][CatalogueTable],
) {
  const file = path.join(folder, tableFile(table));
  const hash = createHash('sha256');
  // The header is a line too.
  let rows = -1;
  try {
    await pipeline(
      createReadStream(file),
      createGunzip(),
      async (chunks: AsyncIterable<Buffer>) => {
        for await (const chunk of chunks) {
          hash.update(chunk);
          for (const byte of chunk) if (byte === 0x0a) rows += 1;
        }
      },
    );
  } catch (cause) {
    throw new Error(`Can't read ${file}`, { cause });
  }
  if (hash.digest('hex') !== expected.sha256) {
    throw new Error(`${file} does not match its SHA-256 in ${SUMMARY_FILE}`);
  }
  if (rows !== expected.rows) {
    throw new Error(`${file} has ${rows} rows, but ${SUMMARY_FILE} says ${expected.rows}`);
  }
}
