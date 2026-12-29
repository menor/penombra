// Turns the release cases into raw MusicBrainz tables, with every column in its place.
import {
  NO_LABEL,
  NO_LABEL_MBID,
  RELEASE_ARTIST,
  RELEASE_GROUPS,
  type SyntheticDate,
} from './synthetic-releases.ts';
import { mbid, TIME, type Rows } from './synthetic-rows.ts';

const PRIMARY_TYPES = ['Album', 'EP'];
/** In MusicBrainz's order, which is not alphabetical. */
const SECONDARY_TYPES = ['Live', 'Remix'];
const IMAGE_TYPES = ['Front', 'Back'];
const COUNTRY = 1;
const NO_DATE: SyntheticDate = [null, null, null];

const RELEASES = RELEASE_GROUPS.flatMap(({ releases }) => releases);
const LABELS = [...new Set(RELEASES.flatMap(({ labels = [] }) => labels))].filter(
  (label) => label !== null,
);
const URLS = [
  ...new Set([
    ...RELEASES.flatMap(({ links = [] }) => links),
    ...RELEASE_GROUPS.flatMap(({ link }) => link ?? []),
  ]),
];

/** The ID of a value is its place in its list, from 1. */
const idIn = (list: string[], value: string) => list.indexOf(value) + 1;

/** Far above the IDs of the release groups in synthetic-dump.ts. */
const releaseGroupId = (index: number) => 90_000 + index;

const typeRows = (types: string[]): Rows =>
  types.map((name, index) => [index + 1, name, null, index, null, mbid(8, index)]);

/** `artistId` gives the ID of an artist, which is also the ID of their artist credit. */
export function createReleaseTables(artistId: (name: string) => number) {
  const releaseGroup: Rows = [];
  const releaseGroupMeta: Rows = [];
  const secondaryTypeJoin: Rows = [];
  const release: Rows = [];
  const releaseCountry: Rows = [];
  const releaseUnknownCountry: Rows = [];
  const releaseLabel: Rows = [];
  const releaseUrl: Rows = [];
  const releaseGroupUrl: Rows = [];
  const coverArt: Rows = [];
  const coverArtType: Rows = [];
  const chosenCover: Rows = [];

  for (const [index, releaseGroupCase] of RELEASE_GROUPS.entries()) {
    const { title, artist = RELEASE_ARTIST, types = [], firstDate, link } = releaseGroupCase;
    const groupId = releaseGroupId(index);
    const credit = artistId(artist);
    const primary = types.find((type) => PRIMARY_TYPES.includes(type));
    const primaryId = primary ? idIn(PRIMARY_TYPES, primary) : null;
    releaseGroup.push([groupId, mbid(2, groupId), title, credit, primaryId, '', 0, TIME]);
    releaseGroupMeta.push(
      [groupId, releaseGroupCase.releases.length, ...(firstDate ?? NO_DATE), null, null], //
    );
    for (const type of types.filter((name) => SECONDARY_TYPES.includes(name))) {
      secondaryTypeJoin.push([groupId, idIn(SECONDARY_TYPES, type), TIME]);
    }
    if (link) releaseGroupUrl.push([1, 1, groupId, idIn(URLS, link), 0, TIME, 0, '', '']);

    for (const [position, releaseCase] of releaseGroupCase.releases.entries()) {
      const { dates = [], dateWithoutCountry, labels = [], links = [] } = releaseCase;
      const { images = [], chosenForCover } = releaseCase;
      const id = groupId * 10 + position;
      const name = `${title}, release ${position + 1}`;
      const unused = [null, null, null, null, null];
      release.push([id, mbid(6, id), name, credit, groupId, ...unused, '', 0, -1, TIME]);
      for (const [country, date] of dates.entries()) {
        releaseCountry.push([id, COUNTRY + country, ...date]);
      }
      if (dateWithoutCountry) releaseUnknownCountry.push([id, ...dateWithoutCountry]);
      for (const label of labels) {
        const labelId = label === null ? null : idIn(LABELS, label);
        const rowId = releaseLabel.length + 1;
        releaseLabel.push([rowId, id, labelId, `SYNTHETIC-${rowId}`, TIME]);
      }
      for (const url of links) {
        releaseUrl.push([releaseUrl.length + 1, 1, id, idIn(URLS, url), 0, TIME, 0, '', '']);
      }
      for (const image of images) {
        const imageId = coverArt.length + 1;
        const sizes = [null, null, null, null];
        coverArt.push([imageId, id, '', 1, imageId, TIME, 0, 'image/jpeg', ...sizes]);
        coverArtType.push([imageId, idIn(IMAGE_TYPES, image)]);
      }
      if (chosenForCover) chosenCover.push([groupId, id]);
    }
  }

  return {
    releaseGroup,
    releaseGroupMeta,
    main: {
      release_group_primary_type: typeRows(PRIMARY_TYPES),
      release_group_secondary_type: typeRows(SECONDARY_TYPES),
      release_group_secondary_type_join: secondaryTypeJoin,
      release,
      release_country: releaseCountry,
      release_unknown_country: releaseUnknownCountry,
      release_label: releaseLabel,
      label: LABELS.map((name, index) => {
        const id = index + 1;
        const gid = name === NO_LABEL ? NO_LABEL_MBID : mbid(7, id);
        return [id, gid, name, ...NO_DATE, ...NO_DATE, null, null, null, '', 0, TIME, false];
      }),
      l_release_url: releaseUrl,
      l_release_group_url: releaseGroupUrl,
      url: URLS.map((url, index) => [index + 1, mbid(9, index), url, 0, TIME]),
    },
    coverArt: {
      'cover_art_archive.art_type': typeRows(IMAGE_TYPES),
      'cover_art_archive.cover_art': coverArt,
      'cover_art_archive.cover_art_type': coverArtType,
      'cover_art_archive.release_group_cover_art': chosenCover,
    },
  };
}
