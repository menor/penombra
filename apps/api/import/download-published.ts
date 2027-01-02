// Run with `pnpm catalogue:download`, and by the image build. Needs no token.
// Downloads the published catalogue that catalogue-summary.json names into apps/api/catalogue.
// How and why: docs/adr/0017-ship-the-catalogue-in-the-image.md
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkTables, readSummary } from '../src/catalogue-folder.ts';
import { CATALOGUE_TABLES, SUMMARY_FILE, tableFile } from '../src/catalogue-summary.ts';
import { downloadFile } from './download.ts';
import { githubReleaseTag } from './github-release-tag.ts';

const RETRY_MS = 1000;
const folder = fileURLToPath(new URL('../catalogue', import.meta.url));

const { content, summary, identity } = await readSummary(
  fileURLToPath(new URL('../catalogue-summary.json', import.meta.url)),
);
const tag = githubReleaseTag(summary, identity);
const releaseUrl = `https://github.com/menor/penombra/releases/download/${tag}/`;

// Files of an earlier catalogue have the same names.
await rm(folder, { recursive: true, force: true });
await mkdir(folder);
await Promise.all(
  CATALOGUE_TABLES.map(tableFile).map((file) =>
    downloadFile(`${releaseUrl}${file}`, path.join(folder, file), RETRY_MS),
  ),
);
await checkTables(folder, summary);
// Last, because the loader can't use the folder without it.
await writeFile(path.join(folder, SUMMARY_FILE), content);
console.log(`Downloaded ${tag} to ${folder}. The files match their summary.`);
