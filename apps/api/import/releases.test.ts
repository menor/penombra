import { beforeAll, expect, test } from 'vitest';
import { createFinishedRun, parseRows, TIMEOUT } from './test-workspace.ts';

// Tests the facts about release groups and their releases: docs/adr/0015-store-only-the-catalogue-facts-a-page-uses.md
// The release groups and their cases are in synthetic-releases.ts.

let releaseGroups: ReturnType<typeof parseRows>;
let releases: ReturnType<typeof parseRows>;
let labels: ReturnType<typeof parseRows>;
let releaseLabels: ReturnType<typeof parseRows>;

beforeAll(async () => {
  const { files, cleanUp } = await createFinishedRun();
  releaseGroups = parseRows(files['release_group.tsv.gz']);
  releases = parseRows(files['release.tsv.gz']);
  labels = parseRows(files['label.tsv.gz']);
  releaseLabels = parseRows(files['release_label.tsv.gz']);
  return cleanUp;
}, TIMEOUT);

function findByTitle(rows: ReturnType<typeof parseRows>, title: string) {
  const found = rows.find((row) => row.title === title);
  if (!found) throw new Error(`No row "${title}"`);
  return found;
}
const findRelease = (title: string) => findByTitle(releases, title);
const findReleaseGroup = (title: string) => findByTitle(releaseGroups, title);

/** The names of the labels that published a release. */
function labelsOf(title: string) {
  const { mbid } = findRelease(title);
  return releaseLabels
    .filter(({ release }) => release === mbid)
    .map(({ label }) => labels.find((row) => row.mbid === label)?.name)
    .toSorted();
}

test('the file holds every fact of a release', () => {
  expect(findRelease('Synthetic: 2 countries, release 1')).toEqual({
    mbid: '60000000-0000-4000-8000-000000099999',
    release_group: '20000000-0000-4000-8000-000000909999',
    title: 'Synthetic: 2 countries, release 1',
    release_year: '2014',
    release_month: '12',
    release_day: '31',
    self_released: 'f',
    bandcamp_url: null,
  });
});

test.for([
  { title: 'Synthetic: 2 countries, release 1', date: ['2014', '12', '31'] },
  { title: 'Synthetic: unknown country, release 1', date: ['2013', '2', '3'] },
  { title: 'Synthetic: only a year, release 1', date: ['2016', null, null] },
  { title: 'Synthetic: a year and a month, release 1', date: ['2016', '4', null] },
  { title: 'Synthetic: a year, and a day in that year, release 1', date: ['2017', '5', '6'] },
  { title: 'Synthetic: no date, release 1', date: [null, null, null] },
  { title: 'Synthetic: no date, release 2', date: [null, null, null] },
])('$title has its earliest known date: $date', ({ title, date }) => {
  const { release_year, release_month, release_day } = findRelease(title);
  expect([release_year, release_month, release_day]).toEqual(date);
});

test.for([
  { title: 'Synthetic: self-released, release 1', selfReleased: 't', names: [] },
  { title: 'Synthetic: no label data, release 1', selfReleased: 'f', names: [] },
  // A catalogue number without a label.
  { title: 'Synthetic: no label data, release 2', selfReleased: 'f', names: [] },
  {
    title: 'Synthetic: several labels, release 1',
    selfReleased: 'f',
    names: ['Synthetic: label A', 'Synthetic: label B'],
  },
  {
    title: 'Synthetic: 2 catalogue numbers on 1 label, release 1',
    selfReleased: 'f',
    names: ['Synthetic: label A'],
  },
  {
    title: 'Synthetic: self-released and on a label, release 1',
    selfReleased: 't',
    names: ['Synthetic: label B'],
  },
])('$title: self-released $selfReleased, labels $names', ({ title, selfReleased, names }) => {
  expect(findRelease(title).self_released).toBe(selfReleased);
  expect(labelsOf(title)).toEqual(names);
});

test('only labels of the catalogue are in, and "[no label]" is not one of them', () => {
  expect(labels.map(({ name }) => name).toSorted()).toEqual([
    'Synthetic: label A',
    'Synthetic: label B',
  ]);
});

test('a release stays out when its release group does', () => {
  expect(releases.filter(({ title }) => title?.includes('outside the catalogue'))).toEqual([]);
});

test.for([
  {
    title: 'Synthetic: album links next to a track link, release 1',
    url: 'https://synthetic.bandcamp.com/album/b',
  },
  {
    title: 'Synthetic: album links next to a track link, release 2',
    url: 'https://synthetic.bandcamp.com/track/d',
  },
  { title: 'Synthetic: links to other pages, release 1', url: null },
  { title: 'Synthetic: link on the release group, release 1', url: null },
])('the Bandcamp link of $title is $url', ({ title, url }) => {
  expect(findRelease(title).bandcamp_url).toBe(url);
});

test.for([
  { title: 'Synthetic: 2 countries', date: ['2014', '12', '31'] },
  { title: 'Synthetic: a year and a month', date: ['2016', '4', null] },
  { title: 'Synthetic: only a year', date: ['2016', null, null] },
  { title: 'Synthetic: no date', date: [null, null, null] },
])('$title has the first release date $date', ({ title, date }) => {
  const { first_release_year, first_release_month, first_release_day } = findReleaseGroup(title);
  expect([first_release_year, first_release_month, first_release_day]).toEqual(date);
});

test.for([
  { title: 'Synthetic: album', types: '{Album}' },
  { title: 'Synthetic: live remix EP', types: '{EP,Remix,Live}' },
  { title: 'Synthetic: no type', types: '{}' },
])('$title has the types $types', ({ title, types }) => {
  expect(findReleaseGroup(title).types).toBe(types);
});

test.for([
  { title: 'Synthetic: chosen cover', release: 1 },
  { title: 'Synthetic: chosen release without a front cover', release: 2 },
  { title: 'Synthetic: earliest cover', release: 2 },
  // Release 2 has the lower MusicBrainz ID.
  { title: 'Synthetic: 2 covers of the same day', release: 2 },
])('the cover of $title is on release $release', ({ title, release }) => {
  const { mbid } = findRelease(`${title}, release ${release}`);
  expect(findReleaseGroup(title).cover_release).toBe(mbid);
});

test('a release group without a front cover has no cover', () => {
  expect(findReleaseGroup('Synthetic: no cover').cover_release).toBeNull();
});
