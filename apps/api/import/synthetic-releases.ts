// The release cases of the synthetic dump. No real data: each release group is named after its case.

export const PRIMARY_TYPES = ['Album', 'EP'] as const;
/** In MusicBrainz's order. */
export const SECONDARY_TYPES = ['Remix', 'Live'] as const;

/** Year, month and day. */
export type SyntheticDate = [number | null, number | null, number | null];

export type SyntheticRelease = {
  /** 1 for each country it came out in. */
  dates?: SyntheticDate[];
  /** For a release whose country MusicBrainz does not know. */
  dateWithoutCountry?: SyntheticDate;
  /** Null is a catalogue number without a label. */
  labels?: (string | null)[];
  links?: string[];
  /** The type of each image in the Cover Art Archive. */
  images?: ('Front' | 'Back')[];
  /** MusicBrainz users chose this release for the cover of its release group. */
  chosenForCover?: true;
};

export type SyntheticReleaseGroup = {
  title: string;
  /** The credited artist. RELEASE_ARTIST by default. */
  artist?: string;
  primaryType?: (typeof PRIMARY_TYPES)[number];
  secondaryTypes?: (typeof SECONDARY_TYPES)[number][];
  firstDate?: SyntheticDate;
  /** The ID of a release group that was merged into this one. */
  mergedMbid?: string;
  /** A link on the release group itself. */
  link?: string;
  releases: SyntheticRelease[];
};

export const RELEASE_ARTIST = 'Synthetic: has the release cases';

/** MusicBrainz's special label for self-released releases. The import knows it by its ID. */
export const NO_LABEL = 'Synthetic: [no label]';
export const NO_LABEL_MBID = '157afde4-4bf5-4039-8ad2-5a15acc85176';

const BANDCAMP = 'https://synthetic.bandcamp.com';

// A later release in a list has a lower MusicBrainz ID.
export const RELEASE_GROUPS: SyntheticReleaseGroup[] = [
  {
    title: 'Synthetic: 2 countries',
    firstDate: [2014, 12, 31],
    releases: [
      {
        dates: [
          [2015, 1, 1],
          [2014, 12, 31],
        ],
      },
    ],
  },
  {
    title: 'Synthetic: unknown country',
    releases: [{ dateWithoutCountry: [2013, 2, 3] }],
  },
  {
    title: 'Synthetic: only a year',
    firstDate: [2016, null, null],
    releases: [{ dates: [[2016, null, null]] }],
  },
  {
    title: 'Synthetic: a year and a month',
    firstDate: [2016, 4, null],
    releases: [{ dates: [[2016, 4, null]] }],
  },
  {
    title: 'Synthetic: a year, and a day in that year',
    releases: [
      {
        dates: [
          [2017, null, null],
          [2017, 5, 6],
        ],
      },
    ],
  },
  { title: 'Synthetic: no date', releases: [{ dates: [[null, null, null]] }, {}] },

  { title: 'Synthetic: self-released', releases: [{ labels: [NO_LABEL] }] },
  { title: 'Synthetic: no label data', releases: [{}, { labels: [null] }] },
  {
    title: 'Synthetic: several labels',
    releases: [{ labels: ['Synthetic: label A', 'Synthetic: label B'] }],
  },
  {
    title: 'Synthetic: 2 catalogue numbers on 1 label',
    releases: [{ labels: ['Synthetic: label A', 'Synthetic: label A'] }],
  },
  {
    title: 'Synthetic: self-released and on a label',
    releases: [{ labels: [NO_LABEL, 'Synthetic: label B'] }],
  },

  {
    title: 'Synthetic: album links next to a track link',
    releases: [
      {
        links: [
          // Before the album links in alphabetical order.
          'https://a-synthetic.bandcamp.com/track/a',
          `${BANDCAMP}/album/c`,
          `${BANDCAMP}/album/b`,
        ],
      },
      { links: [`${BANDCAMP}/track/e`, `${BANDCAMP}/track/d`] },
    ],
  },
  {
    title: 'Synthetic: links to other pages',
    releases: [{ links: [`${BANDCAMP}/`, 'https://synthetic.example/album/a'] }],
  },
  {
    title: 'Synthetic: link on the release group',
    link: `${BANDCAMP}/album/on-the-release-group`,
    releases: [{}],
  },

  {
    title: 'Synthetic: chosen cover',
    releases: [
      { dates: [[2002, 1, 1]], images: ['Front'], chosenForCover: true },
      { dates: [[2001, 1, 1]], images: ['Front'] },
    ],
  },
  {
    title: 'Synthetic: chosen release without a front cover',
    releases: [{ images: ['Back'], chosenForCover: true }, { images: ['Front'] }],
  },
  {
    title: 'Synthetic: earliest cover',
    releases: [
      { dates: [[2001, 1, 1]], images: ['Back'] },
      { dates: [[2002, 1, 1]], images: ['Back', 'Front'] },
      { dates: [[2003, 1, 1]], images: ['Front'] },
      { images: ['Front'] },
    ],
  },
  {
    title: 'Synthetic: 2 covers of the same day',
    releases: [
      { dates: [[2001, 1, 1]], images: ['Front'] },
      { dates: [[2001, 1, 1]], images: ['Front'] },
    ],
  },
  { title: 'Synthetic: no cover', releases: [{ images: ['Back'] }, {}] },

  {
    title: 'Synthetic: album',
    primaryType: 'Album',
    mergedMbid: '50000000-0000-4000-8000-000000000005',
    releases: [{}],
  },
  {
    title: 'Synthetic: live remix EP',
    primaryType: 'EP',
    secondaryTypes: ['Live', 'Remix'],
    releases: [{}],
  },
  { title: 'Synthetic: no type', releases: [{}] },

  {
    title: 'Synthetic: outside the catalogue',
    artist: 'Synthetic: just below 10%',
    mergedMbid: '50000000-0000-4000-8000-000000000006',
    releases: [{ labels: ['Synthetic: label outside the catalogue'] }],
  },
];

/** The ID of a label that was merged into each of these. */
export const MERGED_LABELS = {
  'Synthetic: label A': '50000000-0000-4000-8000-000000000007',
  'Synthetic: label outside the catalogue': '50000000-0000-4000-8000-000000000008',
};
