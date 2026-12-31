import { beforeAll, expect, test } from 'vitest';
import { createFinishedRun, parseRows, TIMEOUT } from './test-workspace.ts';

// Tests the links of artists and labels. The cases are in synthetic-links.ts.

type Rows = ReturnType<typeof parseRows>;
let artists: Rows;
let artistLinks: Rows;
let labels: Rows;
let labelLinks: Rows;

beforeAll(async () => {
  const { files, cleanUp } = await createFinishedRun();
  artists = parseRows(files['artist.tsv.gz']);
  artistLinks = parseRows(files['artist_link.tsv.gz']);
  labels = parseRows(files['label.tsv.gz']);
  labelLinks = parseRows(files['label_link.tsv.gz']);
  return cleanUp;
}, TIMEOUT);

const nameOf = (rows: Rows, mbid: string | null | undefined) =>
  rows.find((row) => row.mbid === mbid)?.name;

test('artists have their home pages on Bandcamp, Discogs and Spotify, and no other link', () => {
  const links = artistLinks.map(({ artist, site, url }) => [nameOf(artists, artist), site, url]);
  expect(links.toSorted()).toEqual([
    ['Synthetic: 2 Bandcamp pages', 'bandcamp', 'https://synthetic-a.bandcamp.com/music'],
    ['Synthetic: 2 Bandcamp pages', 'bandcamp', 'https://synthetic-b.bandcamp.com/'],
    ['Synthetic: a link of each site', 'bandcamp', 'https://synthetic.bandcamp.com/'],
    ['Synthetic: a link of each site', 'discogs', 'https://www.discogs.com/artist/0'],
    ['Synthetic: a link of each site', 'spotify', 'https://open.spotify.com/artist/synthetic'],
  ]);
});

test('labels have their home page on Bandcamp, and no other link', () => {
  const links = labelLinks.map(({ label, site, url }) => [nameOf(labels, label), site, url]);
  expect(links).toEqual([
    ['Synthetic: label A', 'bandcamp', 'https://synthetic-label.bandcamp.com/'],
  ]);
});
