import { beforeAll, expect, test } from 'vitest';
import { createFinishedRun, parseRows, TIMEOUT } from './test-workspace.ts';

// Tests the tags of the catalogue: docs/adr/0015-store-only-facts-a-page-uses.md
// The cases are in synthetic-artist-facts.ts and synthetic-artists.ts.

type Rows = ReturnType<typeof parseRows>;
let tags: Rows;
let artistTags: Rows;
let releaseGroupTags: Rows;
let artists: Rows;
let releaseGroups: Rows;

beforeAll(async () => {
  const { files, cleanUp } = await createFinishedRun();
  tags = parseRows(files['tag.tsv.gz']);
  artistTags = parseRows(files['artist_tag.tsv.gz']);
  releaseGroupTags = parseRows(files['release_group_tag.tsv.gz']);
  artists = parseRows(files['artist.tsv.gz']);
  releaseGroups = parseRows(files['release_group.tsv.gz']);
  return cleanUp;
}, TIMEOUT);

/** The tags of an artist, with their votes. */
function tagsOfArtist(name: string) {
  const mbid = artists.find((row) => row.name === name)?.mbid;
  expect(mbid).toBeDefined();
  return artistTags.filter(({ artist }) => artist === mbid).map(({ tag, votes }) => [tag, votes]);
}

/** The tags of a release group, with their votes. */
function tagsOfReleaseGroup(title: string) {
  const mbid = releaseGroups.find((row) => row.title === title)?.mbid;
  expect(mbid).toBeDefined();
  return releaseGroupTags
    .filter(({ release_group }) => release_group === mbid)
    .map(({ tag, votes }) => [tag, votes]);
}

test('merged spellings on 1 item keep the highest count of votes, not the sum', () => {
  expect(tagsOfArtist('Synthetic: 2 spellings of a tag')).toEqual([
    // The spelling of the glossary, though "darksynth" has more votes.
    ['dark synth', '5'],
    ['late night', '3'],
    ['synthwave', '1'],
  ]);
  expect(tagsOfReleaseGroup('Synthetic: 2 spellings of a tag, release group 1')).toEqual([
    ['dark synth', '4'],
    ['late night', '1'],
  ]);
});

test('spellings that are equally frequent become the first one in alphabetical order', () => {
  expect(tagsOfArtist('Synthetic: a tag spelled as often with a hyphen')).toEqual([
    ['night drive', '1'],
    ['synthwave', '1'],
  ]);
});

test('the 4 core tags use the spelling of the glossary', () => {
  // The only spellings of retrowave in the dump are "RetroWave", "retro wave" and "retro-wave".
  expect(tagsOfReleaseGroup('Synthetic: merged core spellings, release group 1')).toEqual([
    ['retrowave', '1'],
  ]);
});

test('each tag of the catalogue is stored once, and a tag without votes is not', () => {
  expect(tags.map(({ name }) => name)).toEqual([
    'chillwave',
    'coldwave',
    'dark synth',
    'darkwave',
    'late night',
    'night drive',
    'outrun',
    'retrowave',
    'synthwave',
  ]);
});
