import { createHash } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';
import type { Client } from 'pg';
import { to as copyTo } from 'pg-copy-streams';
import {
  CATALOGUE_TABLES,
  CatalogueSummary,
  SUMMARY_FILE,
  tableFile,
  type CatalogueTable,
} from '../src/catalogue-summary.ts';
import type { Settings } from './settings.ts';

/** The unique key of each table. It gives every row a fixed place in its file. */
const ROW_ORDER: Record<CatalogueTable, string> = {
  artist: 'mbid',
  artist_connection: 'artist, position',
  artist_link: 'artist, url',
  tag: 'name',
  artist_tag: 'artist, tag',
  release_group: 'mbid',
  release_group_artist: 'release_group, position',
  release_group_tag: 'release_group, tag',
  release: 'mbid',
  label: 'mbid',
  label_link: 'label, url',
  release_label: 'release, label',
  redirect: 'kind, old_mbid',
};

/** Replacing deletes the folder, so a wrong setting must not cost the owner other files. */
export function checkOutputFolder({ outputFolder }: Settings) {
  if (existsSync(outputFolder) && !existsSync(path.join(outputFolder, SUMMARY_FILE))) {
    throw new Error(`${outputFolder} exists but holds no catalogue. Choose another folder.`);
  }
}

/** Writes the catalogue files, then replaces the last good output with them. */
export async function writeCatalogueFiles(client: Client, { dumpDate, outputFolder }: Settings) {
  const newFolder = `${outputFolder}.new`;
  const oldFolder = `${outputFolder}.old`;
  await rm(newFolder, { recursive: true, force: true });
  await mkdir(newFolder, { recursive: true });

  const tables: Partial<CatalogueSummary['tables']> = {};
  for (const table of CATALOGUE_TABLES) {
    tables[table] = await writeTable(client, table, path.join(newFolder, tableFile(table)));
  }
  const summary = CatalogueSummary.parse({ dumpDate, tables });
  await writeFile(path.join(newFolder, SUMMARY_FILE), `${JSON.stringify(summary, null, 2)}\n`);

  if (existsSync(outputFolder)) {
    await rm(oldFolder, { recursive: true, force: true });
    await rename(outputFolder, oldFolder);
  }
  await rename(newFolder, outputFolder);
  await rm(oldFolder, { recursive: true, force: true });
  return summary;
}

async function writeTable(client: Client, table: CatalogueTable, file: string) {
  const rows = client.query(
    copyTo(
      `copy (select * from catalogue.${table} order by ${ROW_ORDER[table]}) to stdout (header)`,
    ),
  );
  const hash = createHash('sha256');
  await pipeline(
    rows,
    async function* (chunks: AsyncIterable<Buffer>) {
      for await (const chunk of chunks) {
        hash.update(chunk);
        yield chunk;
      }
    },
    createGzip(),
    createWriteStream(file),
  );
  return { rows: rows.rowCount, sha256: hash.digest('hex') };
}
