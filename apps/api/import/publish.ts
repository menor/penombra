// Hand-run only: `pnpm catalogue:publish`. Uploads the catalogue files, then puts their summary in the repo.
// How and why: docs/adr/0017-ship-the-catalogue-in-the-image.md
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { checkTable, readSummary } from '../src/catalogue-folder.ts';
import {
  CATALOGUE_TABLES,
  SUMMARY_FILE,
  tableFile,
  type CatalogueSummary,
} from '../src/catalogue-summary.ts';

const LICENCE_FILE = fileURLToPath(new URL('LICENCE.md', import.meta.url));
/** The summary of the catalogue that this version of the repo ships. */
const REPO_SUMMARY_FILE = fileURLToPath(new URL('../catalogue-summary.json', import.meta.url));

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
const summaryFile = path.join(folder, SUMMARY_FILE);
const { summary, identity } = await readSummary(summaryFile);
const previous = existsSync(REPO_SUMMARY_FILE)
  ? (await readSummary(REPO_SUMMARY_FILE)).summary
  : undefined;
await Promise.all(
  CATALOGUE_TABLES.map((table) => checkTable(folder, table, summary.tables[table])),
);
console.log(`The files in ${folder} match their summary.`);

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
  await copyFile(summaryFile, REPO_SUMMARY_FILE);
  console.log(`Wrote ${REPO_SUMMARY_FILE}. Commit it, and put this table in the pull request:`);
}
console.log(`\n${compareCounts(previous, summary)}`);
