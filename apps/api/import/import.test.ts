import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { beforeAll, expect, onTestFinished, test } from 'vitest';
import { serveFolder, writeSyntheticDump } from './synthetic-dump.ts';

// Tests the import command from dump to files. The dump is synthetic. Each run starts a container.

const DATE = '20260101-000000';
const BROKEN_DATE = '20260102-000000';
const TIMEOUT = 120_000;

/** A server with a synthetic dump, and empty folders for the downloads and the output. */
async function createWorkspace(onFinished: (cleanUp: () => Promise<void>) => void) {
  const root = await mkdtemp(path.join(tmpdir(), 'import-test-'));
  const published = path.join(root, 'published');
  await writeSyntheticDump(published, DATE);
  const server = await serveFolder(published);
  onFinished(async () => {
    server.close();
    await rm(root, { recursive: true });
  });
  const dumps = path.join(root, 'dumps');
  const output = path.join(root, 'catalogue');

  /** Runs the import command. Never throws: a failed run has another exit code. */
  const runImport = async (...args: string[]) => {
    const env = {
      ...process.env,
      DUMP_FOLDER: dumps,
      DUMP_BASE_URL: server.url,
      IMPORT_OUTPUT_FOLDER: output,
    };
    const options = { cwd: path.join(import.meta.dirname, '..'), env };
    try {
      const { stdout, stderr } = await promisify(execFile)(
        process.execPath,
        ['import/run.ts', ...args],
        options,
      );
      return { exitCode: 0, log: stdout + stderr };
    } catch (error) {
      const { code, stdout, stderr } = error as { code: number; stdout: string; stderr: string };
      return { exitCode: code, log: stdout + stderr };
    }
  };
  return { published, dumps, output, requests: server.requests, runImport };
}

/** The raw bytes of each output file, by name. */
async function readOutput(folder: string) {
  const files: Record<string, Buffer> = {};
  for (const file of await readdir(folder)) {
    files[file] = await readFile(path.join(folder, file));
  }
  return files;
}

/** The rows of 1 catalogue file, by column name. An empty value is null. */
function parseRows(file: Buffer | undefined) {
  if (!file) throw new Error('The file is missing');
  const [header = [], ...rows] = gunzipSync(file)
    .toString()
    .trimEnd()
    .split('\n')
    .map((line) => line.split('\t'));
  return rows.map((row) =>
    Object.fromEntries(
      header.map((column, index) => [column, row[index] === String.raw`\N` ? null : row[index]]),
    ),
  );
}

let workspace: Awaited<ReturnType<typeof createWorkspace>>;
let firstRun: Awaited<ReturnType<typeof workspace.runImport>>;
let files: Awaited<ReturnType<typeof readOutput>>;

beforeAll(async () => {
  const cleanUps: (() => Promise<void>)[] = [];
  workspace = await createWorkspace((cleanUp) => cleanUps.push(cleanUp));
  firstRun = await workspace.runImport(DATE);
  expect(firstRun.log).toContain('Done');
  files = await readOutput(workspace.output);
  return async () => {
    for (const cleanUp of cleanUps) await cleanUp();
  };
}, TIMEOUT);

test('it admits an artist by tag share or by their own tag, with all their release groups', () => {
  const artists = parseRows(files['artist.tsv.gz']);
  const releaseGroups = parseRows(files['release_group.tsv.gz']);

  // In the order of their MusicBrainz IDs, which count down in the dump.
  expect(artists.map(({ name }) => name)).toEqual([
    'Synthetic: shares a release group',
    'Synthetic: only the artist is tagged',
    'Synthetic: exactly 10%',
  ]);
  expect(artists[0]).toEqual({
    mbid: '10000000-0000-4000-8000-000000999993',
    name: 'Synthetic: shares a release group',
    type: 'Person',
  });
  expect(releaseGroups).toHaveLength(12);
  expect(releaseGroups[0]).toEqual({
    mbid: '20000000-0000-4000-8000-000000999398',
    title: 'Synthetic: shares a release group, release group 1',
    artist_credit: 'Synthetic: shares a release group & Synthetic: only credited with another',
  });
});

test('a credited artist outside the catalogue keeps their name, without a link', () => {
  const credits = parseRows(files['release_group_artist.tsv.gz']);

  expect(credits).toHaveLength(13);
  expect(credits.slice(0, 2)).toEqual([
    {
      release_group: '20000000-0000-4000-8000-000000999398',
      position: '0',
      artist: '10000000-0000-4000-8000-000000999993',
      name: 'Synthetic: shares a release group',
    },
    {
      release_group: '20000000-0000-4000-8000-000000999398',
      position: '1',
      artist: null,
      name: 'Synthetic: only credited with another',
    },
  ]);
});

test('the summary holds the dump date, and the row count and checksum of each file', () => {
  const sha256 = (file: string) =>
    createHash('sha256')
      .update(gunzipSync(files[file] ?? ''))
      .digest('hex');

  expect(JSON.parse(String(files['summary.json']))).toEqual({
    dumpDate: DATE,
    tables: {
      artist: { rows: 3, sha256: sha256('artist.tsv.gz') },
      release_group: { rows: 12, sha256: sha256('release_group.tsv.gz') },
      release_group_artist: { rows: 13, sha256: sha256('release_group_artist.tsv.gz') },
    },
  });
});

test('it logs the duration of each step', () => {
  const steps = firstRun.log.match(/^.+(?=: \d+\.\d s$)/gm);
  expect(steps).toEqual([
    'Download the dump',
    'Check the archives',
    'Unpack the tables',
    'Start a temporary database',
    'Load the tables',
    'Pick the catalogue',
    'Write the files',
  ]);
});

test('a successful run removes its container and keeps only the dump files', async () => {
  const name = /^Container: (.+)$/m.exec(firstRun.log)?.[1];
  expect(name).toMatch(/^penombra-import-/);
  const { stdout } = await promisify(execFile)('docker', [
    'ps',
    '--all',
    '--quiet',
    `--filter=name=${name}`,
  ]);
  expect(stdout).toBe('');
  expect(await readdir(workspace.dumps)).toEqual([DATE]);
  expect(await readdir(path.join(workspace.dumps, DATE))).toEqual([
    'SHA256SUMS',
    'mbdump-cover-art-archive.tar.bz2',
    'mbdump-derived.tar.bz2',
    'mbdump.tar.bz2',
  ]);
});

test(
  'a second run on the same dump gives identical files and downloads nothing',
  async () => {
    const requestsBefore = workspace.requests.length;
    const writtenAt = async () => (await stat(path.join(workspace.output, 'summary.json'))).mtimeMs;
    const firstWrittenAt = await writtenAt();

    const secondRun = await workspace.runImport(DATE);

    expect(secondRun.exitCode).toBe(0);
    // Proves that the second run replaced the output.
    expect(await writtenAt()).toBeGreaterThan(firstWrittenAt);
    expect(await readOutput(workspace.output)).toEqual(files);
    expect(workspace.requests).toHaveLength(requestsBefore);
  },
  TIMEOUT,
);

test.concurrent.for([
  {
    failure: 'an archive that does not match its published SHA-256',
    error: /mbdump-derived\.tar\.bz2 does not match its published SHA-256/,
    async breakDump(published: string) {
      await appendFile(path.join(published, BROKEN_DATE, 'mbdump-derived.tar.bz2'), 'damage');
    },
  },
  {
    failure: 'a table that does not load',
    error: /missing data for column "last_updated"/,
    async breakDump(published: string) {
      await writeSyntheticDump(published, BROKEN_DATE, (tables) => {
        for (const row of tables['mbdump.tar.bz2'].release_group) row.pop();
      });
    },
  },
])(
  '$failure stops the run and keeps the last good output, and the next run works',
  { timeout: TIMEOUT },
  async ({ error, breakDump }, context) => {
    const { published, output, runImport } = await createWorkspace(context.onTestFinished);
    await writeSyntheticDump(published, BROKEN_DATE);
    await breakDump(published);
    expect(await runImport(DATE)).toMatchObject({ exitCode: 0 });
    const before = await readOutput(output);

    const failed = await runImport(BROKEN_DATE);

    expect(failed.exitCode).toBe(1);
    expect(failed.log).toMatch(error);
    expect(await readOutput(output)).toEqual(before);
    expect(await runImport(DATE)).toMatchObject({ exitCode: 0 });
    expect(await readOutput(output)).toEqual(before);
  },
);

test.for([{ args: [] }, { args: ['latest'] }])(
  'it never picks a dump by itself: $args is refused',
  async ({ args }) => {
    const requestsBefore = workspace.requests.length;

    const { exitCode, log } = await workspace.runImport(...args);

    expect(exitCode).toBe(1);
    expect(log).toMatch(/Name a dump by its date/);
    expect(workspace.requests).toHaveLength(requestsBefore);
  },
);

test('it refuses to replace a folder that holds something else, before it downloads', async () => {
  const { output, requests, runImport } = await createWorkspace(onTestFinished);
  await mkdir(output);
  await writeFile(path.join(output, 'thesis.txt'), 'Not a catalogue');

  const { exitCode, log } = await runImport(DATE);

  expect(exitCode).toBe(1);
  expect(log).toMatch(/holds no catalogue/);
  expect(await readdir(output)).toEqual(['thesis.txt']);
  expect(requests).toEqual([]);
});
