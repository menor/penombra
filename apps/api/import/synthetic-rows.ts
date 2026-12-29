// What every part of the synthetic dump uses to write rows in MusicBrainz's format.

export type Value = string | number | boolean | null;
export type Rows = Value[][];

export const TIME = '2026-01-01 00:00:00+00';

/** Counts down, so the rows are not already sorted by MusicBrainz ID. */
export const mbid = (kind: number, id: number) =>
  `${kind}0000000-0000-4000-8000-${String(999_999 - id).padStart(12, '0')}`;
