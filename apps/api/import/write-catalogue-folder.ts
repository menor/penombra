import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  CATALOGUE_TABLES,
  CatalogueSummary,
  SUMMARY_FILE,
  tableFile,
  type CatalogueTable,
} from '../src/catalogue-summary.ts';

/** Writes small catalogue files from lines in memory. The first line of each table is its header. */
export async function writeCatalogueFolder(
  folder: string,
  dumpDate: string,
  lines: Record<CatalogueTable, string[]>,
) {
  await mkdir(folder, { recursive: true });
  const tables: Partial<CatalogueSummary['tables']> = {};
  for (const table of CATALOGUE_TABLES) {
    const content = lines[table].map((line) => `${line}\n`).join('');
    await writeFile(path.join(folder, tableFile(table)), gzipSync(content));
    const sha256 = createHash('sha256').update(content).digest('hex');
    tables[table] = { rows: lines[table].length - 1, sha256 };
  }
  const summary = CatalogueSummary.parse({ dumpDate, tables });
  await writeFile(path.join(folder, SUMMARY_FILE), `${JSON.stringify(summary, null, 2)}\n`);
  return summary;
}
