import { beforeAll, expect, test } from 'vitest';
import { createFinishedRun, parseRows, TIMEOUT } from './test-workspace.ts';

// Tests the facts about artists: docs/adr/0015-store-only-facts-a-page-uses.md
// The artists and their cases are in synthetic-artist-facts.ts.

let artists: ReturnType<typeof parseRows>;
let connections: ReturnType<typeof parseRows>;

beforeAll(async () => {
  const { files, cleanUp } = await createFinishedRun();
  artists = parseRows(files['artist.tsv.gz']);
  connections = parseRows(files['artist_connection.tsv.gz']);
  return cleanUp;
}, TIMEOUT);

function findArtist(name: string) {
  const found = artists.find((row) => row.name === name);
  if (!found) throw new Error(`No artist "${name}"`);
  return found;
}

test.for([
  { name: 'Synthetic: based in a country', country: 'ES' },
  { name: 'Synthetic: based in a region', country: 'ES' },
  { name: 'Synthetic: based in a city', country: 'ES' },
  { name: 'Synthetic: based in a city that changed country', country: 'ES' },
  { name: 'Synthetic: based in an area without a code', country: null },
  { name: 'Synthetic: based nowhere', country: null },
])('$name has the country $country', ({ name, country }) => {
  expect(findArtist(name).country).toBe(country);
});

/** Who an artist is connected to, in order. A name without a link is only text. */
function connectionsOf(name: string) {
  const { mbid } = findArtist(name);
  return connections
    .filter(({ artist }) => artist === mbid)
    .map(({ position, kind, connected_artist, name: connected }) => ({
      position,
      kind,
      name: connected,
      linkTo: artists.find((row) => row.mbid === connected_artist)?.name ?? connected_artist,
    }));
}

test('a band has its members, and a member outside the catalogue is only a name', () => {
  expect(connectionsOf('Synthetic: band')).toEqual([
    {
      position: '0',
      kind: 'member',
      name: 'Synthetic: member in the catalogue',
      linkTo: 'Synthetic: member in the catalogue',
    },
    {
      position: '1',
      kind: 'member',
      name: 'Synthetic: member outside the catalogue',
      linkTo: null,
    },
  ]);
});

test('the band of a member is one of their other projects', () => {
  expect(connectionsOf('Synthetic: member in the catalogue')).toEqual([
    { position: '0', kind: 'project', name: 'Synthetic: band', linkTo: 'Synthetic: band' },
  ]);
});

test('a solo artist has the other names and the bands of the person, never the legal name', () => {
  expect(connectionsOf('Synthetic: alias')).toEqual([
    {
      position: '0',
      kind: 'project',
      name: 'Synthetic: 1-person band',
      linkTo: 'Synthetic: 1-person band',
    },
    {
      position: '1',
      kind: 'project',
      name: 'Synthetic: band of the legal name',
      linkTo: null,
    },
    {
      position: '2',
      kind: 'project',
      name: 'Synthetic: side project in the catalogue',
      linkTo: 'Synthetic: side project in the catalogue',
    },
    {
      position: '3',
      kind: 'project',
      name: 'Synthetic: side project outside the catalogue',
      linkTo: null,
    },
  ]);
});

test('an alias does not lead to a legal name that is in the catalogue', () => {
  expect(connectionsOf('Synthetic: alias of a legal name in the catalogue')).toEqual([]);
  expect(connectionsOf('Synthetic: legal name in the catalogue')).toEqual([
    {
      position: '0',
      kind: 'project',
      name: 'Synthetic: alias of a legal name in the catalogue',
      linkTo: 'Synthetic: alias of a legal name in the catalogue',
    },
  ]);
});

test('a band of 1 person has their other projects', () => {
  expect(connectionsOf('Synthetic: 1-person band').map(({ name }) => name)).toEqual([
    'Synthetic: alias',
    'Synthetic: band of the legal name',
    'Synthetic: side project in the catalogue',
    'Synthetic: side project outside the catalogue',
  ]);
});
