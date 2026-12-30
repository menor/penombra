import { appendFile } from 'node:fs/promises';
import { beforeAll, expect, onTestFinished, test } from 'vitest';
import { FACT_ARTISTS } from './synthetic-artist-facts.ts';
import { createFinishedRun, createWorkspace, DATE, parseRows, TIMEOUT } from './test-workspace.ts';

// Tests who gets into the catalogue: docs/adr/0014-admit-whole-artists-by-tag-share.md
// The artists and their cases are in synthetic-artists.ts.

let log: string;
let artists: ReturnType<typeof parseRows>;
let titles: (string | null | undefined)[];
let credits: ReturnType<typeof parseRows>;

beforeAll(async () => {
  const run = await createFinishedRun();
  ({ log } = run);
  artists = parseRows(run.files['artist.tsv.gz']);
  titles = parseRows(run.files['release_group.tsv.gz']).map(({ title }) => title);
  credits = parseRows(run.files['release_group_artist.tsv.gz']);
  return run.cleanUp;
}, TIMEOUT);

/** The titles of the release groups of 1 artist. */
const titlesBy = (artist: string) => titles.filter((title) => title?.startsWith(`${artist},`));

test('it admits exactly the artists that the rule and the exceptions let in', () => {
  // Those are there for their facts: artists.test.ts.
  const factArtists = new Set(FACT_ARTISTS.map(({ name }) => name));
  const names = artists.map(({ name }) => String(name)).filter((name) => !factArtists.has(name));
  expect(names.toSorted()).toEqual(
    [
      'Synthetic: exactly 10%',
      'Synthetic: only the artist is tagged',
      'Synthetic: shares a release group',
      'Synthetic: has the release cases',
      'Synthetic: as many rival as core',
      'Synthetic: 2 rivals outnumber core only together',
      'Synthetic: merged core spellings',
      'Synthetic: 2 rival spellings on 1 release group',
      'Synthetic: outrun is a core tag',
      'Synthetic: a rival tag with 0 votes',
      'Synthetic: exception in',
      'Synthetic: merged exception in',
    ].toSorted(),
  );
});

test('an admitted artist brings all their release groups, tagged or not', () => {
  expect(titlesBy('Synthetic: exactly 10%')).toHaveLength(10);
});

test('a tagged release group stays out when its artist does', () => {
  expect(titlesBy('Synthetic: pop star with 1 tagged single')).toEqual([]);
});

test('a various-artists compilation is in only when it carries a core tag', () => {
  expect(titlesBy('Synthetic: Various Artists')).toEqual([
    'Synthetic: Various Artists, release group 1',
  ]);
  expect(credits.filter(({ name }) => name === 'Synthetic: Various Artists')).toEqual([
    expect.objectContaining({ position: '0', artist: null }),
  ]);
});

test('a shared release group is in, and the artist outside the catalogue has no link', () => {
  const title = 'Synthetic: shares a release group, release group 1';
  const releaseGroup = '20000000-0000-4000-8000-000000999398';

  expect(titles).toContain(title);
  expect(credits.filter(({ release_group }) => release_group === releaseGroup)).toEqual([
    {
      release_group: releaseGroup,
      position: '0',
      artist: '10000000-0000-4000-8000-000000999993',
      name: 'Synthetic: shares a release group',
    },
    {
      release_group: releaseGroup,
      position: '1',
      artist: null,
      name: 'Synthetic: only credited with another',
    },
  ]);
});

test('an exception that matches no artist logs a warning', () => {
  expect(log.match(/^Exception matches no artist: .+$/gm)).toEqual([
    'Exception matches no artist: Synthetic: exception that matches nothing (50000000-0000-4000-8000-000000000002)',
  ]);
});

test.for([
  { problem: 'no decision', line: 'Synthetic: broken,50000000-0000-4000-8000-000000000003' },
  {
    problem: 'an unknown decision',
    line: 'Synthetic: broken,50000000-0000-4000-8000-000000000003,maybe',
  },
  { problem: 'a broken MusicBrainz ID', line: 'Synthetic: broken,50000000,in' },
  { problem: 'no name', line: ',50000000-0000-4000-8000-000000000003,in' },
])('a line with $problem stops the run before it downloads', async ({ line }) => {
  const { exceptions, requests, runImport } = await createWorkspace(onTestFinished);
  await appendFile(exceptions, `${line}\n`);

  const { exitCode, log: failedLog } = await runImport(DATE);

  expect(exitCode).toBe(1);
  // After the header, 4 exceptions and 1 that matches nothing.
  expect(failedLog).toMatch(/exceptions\.csv, line 7:/);
  expect(requests).toEqual([]);
});

test(
  'an artist who is both in and out stops the run, also through a merged ID',
  async () => {
    const { exceptions, runImport } = await createWorkspace(onTestFinished);
    // The ID of "Synthetic: merged exception in", whose old ID is "in".
    await appendFile(exceptions, 'Synthetic: again,10000000-0000-4000-8000-000000999980,out\n');

    const { exitCode, log: failedLog } = await runImport(DATE);

    expect(exitCode).toBe(1);
    expect(failedLog).toMatch(/both in and out in the exceptions file: Synthetic: again/);
  },
  TIMEOUT,
);
