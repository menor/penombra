// The links of artists and labels in the synthetic dump. No real data: no page has these addresses.
import { linkInfoRow, linkRow, mbid, TIME, type Rows } from './synthetic-rows.ts';

type SyntheticLink = {
  /** The name of the artist or label. */
  of: string;
  url: string;
  /** The page is gone, or no longer theirs. */
  ended?: true;
};

const ARTIST_LINKS: SyntheticLink[] = [
  { of: 'Synthetic: a link of each site', url: 'https://synthetic.bandcamp.com/' },
  { of: 'Synthetic: a link of each site', url: 'https://www.discogs.com/artist/0' },
  { of: 'Synthetic: a link of each site', url: 'https://open.spotify.com/artist/synthetic' },
  { of: 'Synthetic: 2 Bandcamp pages', url: 'https://synthetic-b.bandcamp.com/' },
  { of: 'Synthetic: 2 Bandcamp pages', url: 'https://synthetic-a.bandcamp.com/music' },
  { of: 'Synthetic: other links', url: 'https://synthetic.example/' },
  { of: 'Synthetic: other links', url: 'https://bandcamp.com/synthetic-fan' },
  { of: 'Synthetic: other links', url: 'https://synthetic.bandcamp.com/album/a' },
  { of: 'Synthetic: other links', url: 'https://www.discogs.com/user/synthetic' },
  { of: 'Synthetic: other links', url: 'https://open.spotify.com/user/synthetic' },
  { of: 'Synthetic: other links', url: 'https://ended.bandcamp.com/', ended: true },
  { of: 'Synthetic: just below 10%', url: 'https://outside.bandcamp.com/' },
];

const LABEL_LINKS: SyntheticLink[] = [
  { of: 'Synthetic: label A', url: 'https://synthetic-label.bandcamp.com/' },
  { of: 'Synthetic: label A', url: 'https://www.discogs.com/label/0' },
  { of: 'Synthetic: label B', url: 'https://ended.bandcamp.com/', ended: true },
  { of: 'Synthetic: label outside the catalogue', url: 'https://outside.bandcamp.com/' },
];

/** Far above the IDs of the other links and URLs. */
const LINK = 1000;
const ENDED_LINK = 1001;
const urlId = (index: number) => 1000 + index;

/** `artistId` and `labelId` give the ID of an artist or a label by name. */
export function createLinkTables(
  artistId: (name: string) => number,
  labelId: (name: string) => number,
) {
  const links = [...ARTIST_LINKS, ...LABEL_LINKS];
  const linkRows = (from: SyntheticLink[], idOf: (name: string) => number): Rows =>
    from.map((link, index) =>
      linkRow(index + 1, link.ended ? ENDED_LINK : LINK, idOf(link.of), urlId(links.indexOf(link))),
    );
  return {
    l_artist_url: linkRows(ARTIST_LINKS, artistId),
    l_label_url: linkRows(LABEL_LINKS, labelId),
    link: [linkInfoRow(LINK, 0, false), linkInfoRow(ENDED_LINK, 0, true)],
    url: links.map(({ url }, index) => [urlId(index), mbid('url', urlId(index)), url, 0, TIME]),
  };
}
