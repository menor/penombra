// Hand-run only: `pnpm catalogue:publish`. Uploads the catalogue files, then puts their summary in the repo.
// How and why: docs/adr/0017-ship-the-catalogue-in-the-image.md
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createGunzip } from 'node:zlib';
import { z } from 'zod';
import {
  CATALOGUE_TABLES,
  CatalogueSummary,
  SUMMARY_FILE,
  tableFile,
  type CatalogueTable,
} from '../src/catalogue-summary.ts';

const LICENCE_FILE = fileURLToPath(new URL('LICENCE.md', import.meta.url));
/** The summary of the catalogue that this version of the repo ships. */
const REPO_SUMMARY_FILE = fileURLToPath(new URL('../catalogue-summary.json', import.meta.url));

const parseSummary = (content: Buffer) => CatalogueSummary.parse(JSON.parse(content.toString()));

/** Returns the output. The reason of a failure goes straight to the terminal. */
function gh(...args: string[]) {
  const { error, status, stdout } = spawnSync('gh', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  if (error) throw error;
  if (status !== 0) throw new Error(`gh ${args.slice(0, 2).join(' ')} failed`);
  return stdout.trim();
}

/** Throws if the content of a file differs from its row count or checksum in the summary. */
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

/** A draft counts too: it may be the rest of a failed upload. */
function refuseOverwrite(tag: string, folder: string) {
  const list = gh('release', 'list', '--limit', '1000', '--json', 'tagName,isDraft');
  const releases = z.array(z.object({ tagName: z.string(), isDraft: z.boolean() }));
  const existing = releases.parse(JSON.parse(list)).find(({ tagName }) => tagName === tag);
  if (existing?.isDraft) {
    throw new Error(
      `A draft of ${tag} exists. Its files may be incomplete. Delete it, then publish again: gh release delete ${tag}`,
    );
  }
  if (existing) {
    throw new Error(
      `${tag} is already published. A published catalogue is never overwritten.\nIf the repo lacks its summary, copy it: cp ${path.join(folder, SUMMARY_FILE)} ${REPO_SUMMARY_FILE}`,
    );
  }
}

/** A Markdown table for the pull request. */
function compareCounts(before: CatalogueSummary | undefined, after: CatalogueSummary) {
  const count = new Intl.NumberFormat('en');
  const percent = new Intl.NumberFormat('en', {
    style: 'percent',
    maximumFractionDigits: 2,
    signDisplay: 'exceptZero',
  });
  const rows = CATALOGUE_TABLES.map((table) => {
    const newCount = after.tables[table].rows;
    const oldCount = before?.tables[table].rows;
    // A change from 0 has no percentage.
    const change = oldCount ? percent.format(newCount / oldCount - 1) : '–';
    const oldText = oldCount === undefined ? '–' : count.format(oldCount);
    return `| ${table} | ${oldText} | ${count.format(newCount)} | ${change} |`;
  });
  return [
    `| Rows | Before (${before?.dumpDate ?? 'none'}) | After (${after.dumpDate}) | Change |`,
    '|---|---:|---:|---:|',
    ...rows,
  ].join('\n');
}

const { draft } = parseArgs({ options: { draft: { type: 'boolean', default: false } } }).values;
const settings = z.object({ IMPORT_OUTPUT_FOLDER: z.string().min(1) }).safeParse(process.env);
if (!settings.success) throw new Error(z.prettifyError(settings.error));
const folder = path.resolve(settings.data.IMPORT_OUTPUT_FOLDER);

// Everything that can fail without the network comes first.
const content = await readFile(path.join(folder, SUMMARY_FILE));
const summary = parseSummary(content);
const previous = existsSync(REPO_SUMMARY_FILE)
  ? parseSummary(await readFile(REPO_SUMMARY_FILE))
  : undefined;
await Promise.all(
  CATALOGUE_TABLES.map((table) => checkTable(folder, table, summary.tables[table])),
);
console.log(`The files in ${folder} match their summary.`);

// The catalogue's identity is the SHA-256 of its summary, byte for byte.
const identity = createHash('sha256').update(content).digest('hex');
const tag = `catalogue-${summary.dumpDate}-${identity.slice(0, 12)}`;
refuseOverwrite(tag, folder);

// A draft is not public. So a failed upload never shows a GitHub Release with missing files.
const files = [SUMMARY_FILE, ...CATALOGUE_TABLES.map(tableFile)].map((file) =>
  path.join(folder, file),
);
const titleAndNotes = ['--title', tag, '--notes-file', LICENCE_FILE];
const draftUrl = gh('release', 'create', tag, '--draft', ...titleAndNotes, ...files, LICENCE_FILE);

if (draft) {
  console.log(`Draft: ${draftUrl}\nNothing is public, and the summary in the repo is unchanged.`);
} else {
  console.log(`Published: ${gh('release', 'edit', tag, '--draft=false')}`);
  await writeFile(REPO_SUMMARY_FILE, content);
  console.log(`Wrote ${REPO_SUMMARY_FILE}. Commit it, and put this table in the pull request:`);
}
console.log(`\n${compareCounts(previous, summary)}`);
