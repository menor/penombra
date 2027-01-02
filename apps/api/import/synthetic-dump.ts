// A tiny synthetic dump in MusicBrainz's own format.
// Its cases: synthetic-artists.ts, synthetic-artist-facts.ts, synthetic-links.ts and synthetic-releases.ts
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { areaId, createArtistFactTables } from './synthetic-artist-facts.ts';
import { ARTISTS, UNMATCHED_EXCEPTION } from './synthetic-artists.ts';
import { createLinkTables } from './synthetic-links.ts';
import { createReleaseTables, labelId } from './synthetic-release-tables.ts';
import { mbid, TIME, type Rows, type Value } from './synthetic-rows.ts';

const run = promisify(execFile);

/** How many bytes a dropped connection delivers. */
export const DROPPED_AFTER = 1000;

const ARTIST_TYPES = ['Person', 'Group'];

const TAGS = [
  ...new Set([
    'synthwave',
    ...ARTISTS.flatMap(({ tagged, facts }) =>
      Object.keys({ ...tagged, ...facts?.tags, ...facts?.releaseGroupTags }),
    ),
  ]),
];
const tagId = (tag: string) => TAGS.indexOf(tag) + 1;

const idOf = (name: string) => ARTISTS.findIndex((other) => other.name === name) + 1;

const artistMbid = (name: string) => {
  const id = idOf(name);
  return ARTISTS[id - 1]?.mbid ?? mbid('artist', id);
};

/** The exceptions file that belongs to the dump. */
export function syntheticExceptions() {
  const lines = ARTISTS.filter(({ exception }) => exception).map(
    ({ name, mergedMbid, exception }) =>
      [name, mergedMbid ?? artistMbid(name), exception].join(','),
  );
  return `${['name,mbid,decision', ...lines, UNMATCHED_EXCEPTION].join('\n')}\n`;
}

/** Fills the raw MusicBrainz tables, with every column in its place. */
function createTables() {
  const artist: Rows = [];
  const artistRedirect: Rows = [];
  const artistCredit: Rows = [];
  const artistCreditName: Rows = [];
  const releaseTables = createReleaseTables(idOf);
  const releaseGroup: Rows = [];
  const releaseGroupMeta: Rows = [];
  const artistTag: Rows = [];
  const releaseGroupTag: Rows = [];

  for (const artistCase of ARTISTS) {
    const { name, releaseGroups, tagged = {}, votes = 1 } = artistCase;
    const { artistVotes, sharedWith, mergedMbid, facts } = artistCase;
    const id = idOf(name);
    const gid = artistMbid(name);
    const noDates = [null, null, null, null, null, null];
    const type = ARTIST_TYPES.indexOf(facts?.type ?? 'Person') + 1;
    const area = facts?.area ? areaId(facts.area) : null;
    artist.push(
      [id, gid, name, name, ...noDates, type, area, null, '', 0, TIME, false, null, null], //
    );
    if (artistVotes !== undefined) artistTag.push([id, tagId('synthwave'), artistVotes, TIME]);

    for (const [tag, count] of Object.entries(facts?.tags ?? {})) {
      artistTag.push([id, tagId(tag), count, TIME]);
    }
    for (const [tag, count] of Object.entries(facts?.releaseGroupTags ?? {})) {
      releaseGroupTag.push([id * 100 + 1, tagId(tag), count, TIME]);
    }

    if (mergedMbid) artistRedirect.push([mergedMbid, id, TIME]);

    const creditName = sharedWith ? `${name} & ${sharedWith}` : name;
    artistCredit.push([
      id,
      creditName,
      sharedWith ? 2 : 1,
      releaseGroups,
      TIME,
      0,
      mbid('artistCredit', id),
    ]);
    artistCreditName.push([id, 0, id, name, sharedWith ? ' & ' : '']);
    if (sharedWith) artistCreditName.push([id, 1, idOf(sharedWith), sharedWith, '']);

    for (let number = 1; number <= releaseGroups; number++) {
      const releaseGroupId = id * 100 + number;
      const title = `${name}, release group ${number}`;
      releaseGroup.push([
        releaseGroupId,
        mbid('releaseGroup', releaseGroupId),
        title,
        id,
        null,
        '',
        0,
        TIME,
      ]);
      releaseGroupMeta.push([releaseGroupId, 0, null, null, null, null, null]);
    }
    for (const [tag, numbers] of Object.entries(tagged)) {
      for (const number of numbers) {
        releaseGroupTag.push([id * 100 + number, tagId(tag), votes, TIME]);
      }
    }
  }

  const artistFactTables = createArtistFactTables(idOf);
  const linkTables = createLinkTables(idOf, labelId);
  return {
    'mbdump.tar.bz2': {
      artist,
      artist_gid_redirect: artistRedirect,
      artist_type: ARTIST_TYPES.map((type, index) => [
        index + 1,
        type,
        null,
        index,
        null,
        mbid('artistType', index + 1),
      ]),
      artist_credit: artistCredit,
      artist_credit_name: artistCreditName,
      release_group: [...releaseGroup, ...releaseTables.releaseGroup],
      ...releaseTables.main,
      ...artistFactTables,
      ...linkTables,
      link: [...artistFactTables.link, ...linkTables.link],
      url: [...releaseTables.main.url, ...linkTables.url],
    },
    'mbdump-derived.tar.bz2': {
      tag: TAGS.map((tag) => [tagId(tag), tag, 1]),
      artist_tag: artistTag,
      release_group_tag: releaseGroupTag,
      release_group_meta: [...releaseGroupMeta, ...releaseTables.releaseGroupMeta],
    },
    'mbdump-cover-art-archive.tar.bz2': releaseTables.coverArt,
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
  {
    change,
    schemaNumber = 31,
  }: { change?: (tables: ReturnType<typeof createTables>) => void; schemaNumber?: number } = {},
) {
  const tables = createTables();
  change?.(tables);
  const folder = path.join(root, date);
  await mkdir(folder, { recursive: true });
  let checksums = '';
  for (const [archive, contents] of Object.entries(tables)) {
    const content = await mkdtemp(path.join(tmpdir(), 'synthetic-dump-'));
    await mkdir(path.join(content, 'mbdump'));
    for (const [table, rows] of Object.entries<Rows>(contents)) {
      await writeFile(path.join(content, 'mbdump', table), rows.map(toLine).join(''));
    }
    await writeFile(path.join(content, 'SCHEMA_SEQUENCE'), `${schemaNumber}\n`);
    // As in a real archive, the schema number comes before the tables.
    const members = ['SCHEMA_SEQUENCE', 'mbdump'];
    await run('tar', ['-cjf', path.join(folder, archive), '-C', content, ...members]);
    await rm(content, { recursive: true });
    const sha256 = createHash('sha256').update(await readFile(path.join(folder, archive)));
    checksums += `${sha256.digest('hex')} *${archive}\n`;
  }
  await writeFile(path.join(folder, 'SHA256SUMS'), checksums);
}

/** Serves a folder over local HTTP and keeps each request. */
export async function serveFolder(root: string) {
  const requests: { url: string; range?: string; userAgent?: string }[] = [];
  /** What the next requests get instead of a whole answer, by file name. */
  const failures: Record<string, ('429' | '502' | '503' | 'drop')[]> = {};
  const server = createServer(async (request, response) => {
    const { url = '/', headers } = request;
    requests.push({ url, range: headers.range, userAgent: headers['user-agent'] });
    const failure = failures[path.basename(url)]?.shift();
    if (failure && failure !== 'drop') {
      response.writeHead(Number(failure)).end();
      return;
    }
    let content: Buffer;
    try {
      content = await readFile(path.join(root, url));
    } catch {
      response.writeHead(404).end();
      return;
    }
    const start = Number(/^bytes=(\d+)-$/.exec(headers.range ?? '')?.[1] ?? 0);
    if (start > 0 && start >= content.length) {
      response.writeHead(416).end();
      return;
    }
    const rest = content.subarray(start);
    response.writeHead(start > 0 ? 206 : 200, { 'Content-Length': rest.length });
    if (failure === 'drop') {
      response.write(rest.subarray(0, DROPPED_AFTER));
      // Gives the client time to read them: it throws away what it hasn't read.
      setTimeout(() => response.destroy(), 500);
      return;
    }
    response.end(rest);
  });
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}/`, requests, failures, close: () => server.close() };
}
