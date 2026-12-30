// The cases of the synthetic dump for the facts about artists: country, tags and connections.
// No real data: each artist is named after its case.
import type { SyntheticArtist } from './synthetic-artists.ts';
import { linkInfoRow, linkRow, TIME, type Rows } from './synthetic-rows.ts';

type Area = {
  name: string;
  /** The ISO code of a country. */
  code?: string;
  /** The larger areas that this one belongs to. */
  partOf?: string[];
  /** The larger areas that it belonged to before. */
  formerlyPartOf?: string[];
};

const AREAS: Area[] = [
  { name: 'Synthetic: country', code: 'ES' },
  { name: 'Synthetic: region', partOf: ['Synthetic: country'] },
  { name: 'Synthetic: city', partOf: ['Synthetic: region'] },
  { name: 'Synthetic: former country', code: 'DD' },
  {
    name: 'Synthetic: city that changed country',
    partOf: ['Synthetic: region'],
    formerlyPartOf: ['Synthetic: former country'],
  },
  { name: 'Synthetic: area without a code' },
];

export type ArtistFacts = {
  /** A person by default. */
  type?: 'Group';
  /** Where the artist is based. */
  area?: string;
  /** The tags of the artist, with their votes. */
  tags?: Record<string, number>;
  /** The tags of their release group, with their votes. */
  releaseGroupTags?: Record<string, number>;
  /** The people in this band. */
  members?: string[];
  /** The names that this person performs under. */
  performsAs?: string[];
};

/** An artist who is admitted, with 1 release group. */
const admitted = (name: string, facts: ArtistFacts): SyntheticArtist => ({
  name,
  releaseGroups: 1,
  artistVotes: 1,
  facts,
});

const outside = (name: string, facts: ArtistFacts = {}): SyntheticArtist => ({
  name,
  releaseGroups: 1,
  facts,
});

export const FACT_ARTISTS: SyntheticArtist[] = [
  admitted('Synthetic: based in a country', { area: 'Synthetic: country' }),
  admitted('Synthetic: based in a region', { area: 'Synthetic: region' }),
  admitted('Synthetic: based in a city', { area: 'Synthetic: city' }),
  admitted('Synthetic: based in a city that changed country', {
    area: 'Synthetic: city that changed country',
  }),
  admitted('Synthetic: based in an area without a code', {
    area: 'Synthetic: area without a code',
  }),
  admitted('Synthetic: based nowhere', {}),

  admitted('Synthetic: 2 spellings of a tag', {
    tags: { darksynth: 5, 'dark synth': 2, 'late-night': 1, 'late night': 3 },
    releaseGroupTags: { darksynth: 1, 'dark-synth': 4, 'late night': 1 },
  }),
  // Each spelling is on 1 item.
  admitted('Synthetic: a tag spelled as often with a hyphen', { tags: { 'night-drive': 1 } }),
  admitted('Synthetic: a tag spelled as often with a space', { tags: { 'night drive': 1 } }),
  admitted('Synthetic: tags without votes', {
    tags: { 'voted down': -1 },
    releaseGroupTags: { 'no votes': 0 },
  }),

  // Their links are in synthetic-links.ts.
  admitted('Synthetic: a link of each site', {}),
  admitted('Synthetic: 2 Bandcamp pages', {}),
  admitted('Synthetic: other links', {}),

  admitted('Synthetic: band', {
    type: 'Group',
    members: [
      'Synthetic: member outside the catalogue',
      // They left and came back.
      'Synthetic: member outside the catalogue',
      'Synthetic: member in the catalogue',
    ],
  }),
  outside('Synthetic: member outside the catalogue'),
  admitted('Synthetic: member in the catalogue', {}),
  admitted('Synthetic: alias', {}),
  outside('Synthetic: legal name', {
    performsAs: [
      'Synthetic: alias',
      'Synthetic: side project outside the catalogue',
      'Synthetic: side project in the catalogue',
      'Synthetic: 1-person band',
    ],
  }),
  outside('Synthetic: side project outside the catalogue'),
  admitted('Synthetic: side project in the catalogue', {}),
  admitted('Synthetic: 1-person band', { type: 'Group' }),
  outside('Synthetic: band of the legal name', {
    type: 'Group',
    // A band that is a member has no other projects of its own.
    members: ['Synthetic: legal name', 'Synthetic: band'],
  }),
  admitted('Synthetic: legal name in the catalogue', {
    performsAs: ['Synthetic: alias of a legal name in the catalogue'],
  }),
  admitted('Synthetic: alias of a legal name in the catalogue', {}),
];

export const areaId = (name: string) => AREAS.findIndex((area) => area.name === name) + 1;

/** The link types, with MusicBrainz's own IDs. The import knows them by those. */
const LINK_TYPES = {
  'part of': 'de7cc874-8b1b-3a05-8272-f3834c968fb7',
  'member of band': '5be4c609-9afa-4ea0-910b-12ffb71e3821',
  'is person': 'dd9886f2-1dfe-4270-97db-283f6839a666',
};
type LinkType = keyof typeof LINK_TYPES;
/** The ID of a "part of" link that has ended. */
const FORMER_PART_OF = 100;
const linkId = (type: LinkType) => Object.keys(LINK_TYPES).indexOf(type) + 1;

/** The rows of a table that links entity 0 to entity 1. */
const linkRows = (links: { type: LinkType; from: number; to: number }[]): Rows =>
  links.map(({ type, from, to }, index) => linkRow(index + 1, linkId(type), from, to));

/**
 * The raw MusicBrainz tables behind the facts, with every column in its place.
 * `artistId` gives the ID of an artist.
 */
export function createArtistFactTables(artistId: (name: string) => number) {
  return {
    iso_3166_1: AREAS.flatMap(({ name, code }) => (code ? [[areaId(name), code]] : [])),
    l_area_area: AREAS.flatMap(({ name, partOf = [], formerlyPartOf = [] }) => [
      ...partOf.map((larger) => linkRow(1, linkId('part of'), areaId(larger), areaId(name))),
      ...formerlyPartOf.map((larger) => linkRow(1, FORMER_PART_OF, areaId(larger), areaId(name))),
    ]),
    l_artist_artist: linkRows(
      FACT_ARTISTS.flatMap(({ name, facts: { members = [], performsAs = [] } = {} }) => [
        ...members.map((member) => ({
          type: 'member of band' as const,
          from: artistId(member),
          to: artistId(name),
        })),
        ...performsAs.map((alias) => ({
          type: 'is person' as const,
          from: artistId(name),
          to: artistId(alias),
        })),
      ]),
    ),
    link: [
      ...Object.values(LINK_TYPES).map((_, index) => linkInfoRow(index + 1, index + 1, false)),
      linkInfoRow(FORMER_PART_OF, linkId('part of'), true),
    ],
    link_type: Object.entries(LINK_TYPES).map(([name, gid], index) => {
      const phrases = ['', '', ''];
      return [index + 1, null, 0, gid, '', '', name, null, ...phrases, TIME, false, true, 0, 0];
    }),
  } satisfies Record<string, Rows>;
}
