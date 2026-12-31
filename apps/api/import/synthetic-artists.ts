// The artists of the synthetic dump: the admission cases, then the ones in synthetic-artist-facts.ts.
// No real data: each artist is named after its case.

import { FACT_ARTISTS, type ArtistFacts } from './synthetic-artist-facts.ts';
import { RELEASE_ARTIST } from './synthetic-releases.ts';

export type SyntheticArtist = {
  name: string;
  /** How many release groups the artist has, without the ones in synthetic-releases.ts. */
  releaseGroups: number;
  /** Which of them carry a tag, by number from 1. */
  tagged?: Record<string, number[]>;
  /** The votes on each of those tags. 1 by default. */
  votes?: number;
  /** The votes for "synthwave" on the artist. */
  artistVotes?: number;
  /** Another artist, credited on each release group. */
  sharedWith?: string;
  /** Their line in the exceptions file. */
  exception?: 'in' | 'out';
  /** The ID of an artist that was merged into this one. Their line in the exceptions file uses it. */
  mergedMbid?: string;
  /** Their MusicBrainz ID, when the import has to know it. */
  mbid?: string;
  /** What synthetic-artist-facts.ts says about them. */
  facts?: ArtistFacts;
};

export const ARTISTS: SyntheticArtist[] = [
  { name: 'Synthetic: exactly 10%', releaseGroups: 10, tagged: { synthwave: [1] } },
  {
    name: 'Synthetic: just below 10%',
    releaseGroups: 11,
    tagged: { synthwave: [1] },
    mergedMbid: '50000000-0000-4000-8000-000000000004',
  },
  { name: 'Synthetic: only the artist is tagged', releaseGroups: 1, artistVotes: 1 },
  { name: 'Synthetic: no release groups', releaseGroups: 0, artistVotes: 1 },
  {
    name: 'Synthetic: 0 votes',
    releaseGroups: 1,
    tagged: { synthwave: [1] },
    artistVotes: 0,
    votes: 0,
  },
  {
    name: 'Synthetic: shares a release group',
    releaseGroups: 1,
    artistVotes: 1,
    sharedWith: 'Synthetic: only credited with another',
  },
  { name: 'Synthetic: only credited with another', releaseGroups: 0 },
  {
    name: 'Synthetic: as many rival as core',
    releaseGroups: 4,
    tagged: { synthwave: [1, 2], darkwave: [3, 4] },
  },
  {
    name: 'Synthetic: 1 more rival than core',
    releaseGroups: 5,
    tagged: { synthwave: [1, 2], darkwave: [3, 4, 5] },
  },
  {
    name: 'Synthetic: tagged, but more rival than core',
    releaseGroups: 1,
    tagged: { vaporwave: [1] },
    artistVotes: 1,
  },
  {
    name: 'Synthetic: 2 rivals outnumber core only together',
    releaseGroups: 6,
    tagged: { synthwave: [1, 2], coldwave: [3, 4], chillwave: [5, 6] },
  },
  {
    // Each spelling alone stays below 10%.
    name: 'Synthetic: merged core spellings',
    releaseGroups: 30,
    tagged: { RetroWave: [1], 'retro wave': [2], 'retro-wave': [3] },
  },
  {
    name: 'Synthetic: merged rival spellings outnumber core',
    releaseGroups: 3,
    tagged: { synthwave: [1], 'synth-pop': [2], SynthPop: [3] },
  },
  {
    name: 'Synthetic: 2 rival spellings on 1 release group',
    releaseGroups: 2,
    tagged: { synthwave: [1], 'dark wave': [2], darkwave: [2] },
  },
  {
    name: 'Synthetic: pop star with 1 tagged single',
    releaseGroups: 20,
    tagged: { outrun: [1] },
  },
  {
    // MusicBrainz credits every various-artists compilation to this 1 artist.
    // By the rule they would be in: 1 of 2 release groups is tagged, and so are they.
    name: 'Synthetic: Various Artists',
    mbid: '89ad4ac3-39f7-470e-963a-56509c546377',
    releaseGroups: 2,
    tagged: { 'dark synth': [1] },
    artistVotes: 1,
  },
  { name: 'Synthetic: exception in', releaseGroups: 1, exception: 'in' },
  {
    name: 'Synthetic: exception out',
    releaseGroups: 1,
    tagged: { synthwave: [1] },
    exception: 'out',
  },
  {
    name: 'Synthetic: merged exception in',
    releaseGroups: 1,
    exception: 'in',
    mergedMbid: '50000000-0000-4000-8000-000000000001',
  },
  { name: 'Synthetic: exception in without release groups', releaseGroups: 0, exception: 'in' },
  { name: 'Synthetic: outrun is a core tag', releaseGroups: 1, tagged: { outrun: [1] } },
  {
    name: 'Synthetic: coldwave is a rival tag',
    releaseGroups: 3,
    tagged: { synthwave: [1], coldwave: [2, 3] },
  },
  {
    name: 'Synthetic: chillwave is a rival tag',
    releaseGroups: 3,
    tagged: { synthwave: [1], chillwave: [2, 3] },
  },
  {
    // The core tag counts once, so the rival tag outnumbers it.
    name: 'Synthetic: 2 core spellings on 1 release group',
    releaseGroups: 3,
    tagged: { synthwave: [1], 'synth wave': [1], darkwave: [2, 3] },
  },
  {
    name: 'Synthetic: a rival tag with 0 votes',
    releaseGroups: 1,
    tagged: { darkwave: [1] },
    votes: 0,
    artistVotes: 1,
  },
  // Their release groups are in synthetic-releases.ts.
  { name: RELEASE_ARTIST, releaseGroups: 0, artistVotes: 1 },
  ...FACT_ARTISTS,
];

/** An exception for an artist that is not in the dump. */
export const UNMATCHED_EXCEPTION =
  'Synthetic: exception that matches nothing,50000000-0000-4000-8000-000000000002,in';
