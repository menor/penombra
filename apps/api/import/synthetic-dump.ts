// A tiny synthetic dump in MusicBrainz's own format. No real data: each artist is named after its case.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

type Value = string | number | boolean | null;
type Rows = Value[][];

type Artist = {
  name: string;
  /** How many release groups the artist has. */
  releaseGroups: number;
  /** How many of them carry the tag "synthwave". */
  tagged: number;
  /** The votes for "synthwave" on the artist. */
  artistVotes?: number;
  /** The votes on each tagged release group. 1 by default. */
  votes?: number;
  /** Another artist, credited on each release group. */
  sharedWith?: string;
};

const ARTISTS: Artist[] = [
  { name: 'Synthetic: exactly 10%', releaseGroups: 10, tagged: 1 },
  { name: 'Synthetic: just below 10%', releaseGroups: 11, tagged: 1 },
  { name: 'Synthetic: only the artist is tagged', releaseGroups: 1, tagged: 0, artistVotes: 1 },
  { name: 'Synthetic: no release groups', releaseGroups: 0, tagged: 0, artistVotes: 1 },
  { name: 'Synthetic: 0 votes', releaseGroups: 1, tagged: 1, artistVotes: 0, votes: 0 },
  {
    name: 'Synthetic: shares a release group',
    releaseGroups: 1,
    tagged: 0,
    artistVotes: 1,
    sharedWith: 'Synthetic: only credited with another',
  },
  { name: 'Synthetic: only credited with another', releaseGroups: 0, tagged: 0 },
];
const PERSON = 1;
const SYNTHWAVE = 1;
const TIME = '2026-01-01 00:00:00+00';

const idOf = (name: string) => ARTISTS.findIndex((other) => other.name === name) + 1;

/** Counts down, so the rows are not already sorted by MusicBrainz ID. */
const mbid = (kind: number, id: number) =>
  `${kind}0000000-0000-4000-8000-${String(999_999 - id).padStart(12, '0')}`;

/** Fills the raw MusicBrainz tables, with every column in its place. */
function createTables() {
  const artist: Rows = [];
  const artistCredit: Rows = [];
  const artistCreditName: Rows = [];
  const releaseGroup: Rows = [];
  const artistTag: Rows = [];
  const releaseGroupTag: Rows = [];

  for (const { name, releaseGroups, tagged, artistVotes, votes = 1, sharedWith } of ARTISTS) {
    const id = idOf(name);
    const noDates = [null, null, null, null, null, null];
    artist.push(
      [id, mbid(1, id), name, name, ...noDates, PERSON, null, null, '', 0, TIME, false, null, null], //
    );
    if (artistVotes !== undefined) artistTag.push([id, SYNTHWAVE, artistVotes, TIME]);

    const creditName = sharedWith ? `${name} & ${sharedWith}` : name;
    artistCredit.push([id, creditName, sharedWith ? 2 : 1, releaseGroups, TIME, 0, mbid(3, id)]);
    artistCreditName.push([id, 0, id, name, sharedWith ? ' & ' : '']);
    if (sharedWith) artistCreditName.push([id, 1, idOf(sharedWith), sharedWith, '']);

    for (let number = 1; number <= releaseGroups; number++) {
      const releaseGroupId = id * 100 + number;
      const title = `${name}, release group ${number}`;
      releaseGroup.push([releaseGroupId, mbid(2, releaseGroupId), title, id, null, '', 0, TIME]);
      if (number <= tagged) releaseGroupTag.push([releaseGroupId, SYNTHWAVE, votes, TIME]);
    }
  }

  return {
    'mbdump.tar.bz2': {
      artist,
      artist_type: [[PERSON, 'Person', null, 1, null, mbid(4, 1)]],
      artist_credit: artistCredit,
      artist_credit_name: artistCreditName,
      release_group: releaseGroup,
    },
    'mbdump-derived.tar.bz2': {
      tag: [[SYNTHWAVE, 'synthwave', 1]],
      artist_tag: artistTag,
      release_group_tag: releaseGroupTag,
    },
    'mbdump-cover-art-archive.tar.bz2': { cover_art: [] },
  } satisfies Record<string, Record<string, Rows>>;
}

const toLine = (row: Value[]) => `${row.map((value) => formatValue(value)).join('\t')}\n`;

function formatValue(value: Value) {
  if (value === null) return String.raw`\N`;
  return typeof value === 'boolean' ? String(value).charAt(0) : String(value);
}

/** Writes the 3 archives and their checksums to `<root>/<date>`. */
export async function writeSyntheticDump(
  root: string,
  date: string,
  change: (tables: ReturnType<typeof createTables>) => void = () => {},
) {
  const tables = createTables();
  change(tables);
  const folder = path.join(root, date);
  await mkdir(folder, { recursive: true });
  let checksums = '';
  for (const [archive, contents] of Object.entries(tables)) {
    const content = await mkdtemp(path.join(tmpdir(), 'synthetic-dump-'));
    await mkdir(path.join(content, 'mbdump'));
    for (const [table, rows] of Object.entries<Rows>(contents)) {
      await writeFile(path.join(content, 'mbdump', table), rows.map(toLine).join(''));
    }
    await run('tar', ['-cjf', path.join(folder, archive), '-C', content, 'mbdump']);
    await rm(content, { recursive: true });
    const sha256 = createHash('sha256').update(await readFile(path.join(folder, archive)));
    checksums += `${sha256.digest('hex')} *${archive}\n`;
  }
  await writeFile(path.join(folder, 'SHA256SUMS'), checksums);
}

/** Serves a folder over local HTTP and keeps the path of each request. */
export async function serveFolder(root: string) {
  const requests: string[] = [];
  const server = createServer(async (request, response) => {
    const url = request.url ?? '/';
    requests.push(url);
    try {
      response.end(await readFile(path.join(root, url)));
    } catch {
      response.writeHead(404).end();
    }
  });
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/`, requests, close: () => server.close() };
}
