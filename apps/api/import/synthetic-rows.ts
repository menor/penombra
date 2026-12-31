// What every part of the synthetic dump uses to write rows in MusicBrainz's format.

export type Value = string | number | boolean | null;
export type Rows = Value[][];

export const TIME = '2026-01-01 00:00:00+00';

/** The first digit of a MusicBrainz ID. 5 is taken by the IDs in the exceptions file. */
const KINDS = {
  artist: 1,
  releaseGroup: 2,
  artistCredit: 3,
  artistType: 4,
  release: 6,
  label: 7,
  releaseType: 8,
  url: 9,
};

/** Counts down, so the rows are not already sorted by MusicBrainz ID. */
export const mbid = (kind: keyof typeof KINDS, id: number) =>
  `${KINDS[kind]}0000000-0000-4000-8000-${String(999_999 - id).padStart(12, '0')}`;

/** A row of a table that links entity 0 to entity 1, such as `l_artist_url`. */
export const linkRow = (id: number, link: number, from: number, to: number): Value[] => [
  id,
  link,
  from,
  to,
  0,
  TIME,
  0,
  '',
  '',
];

/** A row of the table `link`, without dates. */
export const linkInfoRow = (id: number, linkType: number, ended: boolean): Value[] => [
  id,
  linkType,
  null,
  null,
  null,
  null,
  null,
  null,
  0,
  TIME,
  ended,
];
