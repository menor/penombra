// The artists that the owner put in or left out by hand: docs/adr/0014-admit-whole-artists-by-tag-share.md
import { readFile } from 'node:fs/promises';
import type { Client } from 'pg';
import { z } from 'zod';
import type { Settings } from './settings.ts';

const HEADER = 'name,mbid,decision';

/** 1 line, split at its commas. The name is for the reader: only the ID finds the artist. */
const Exception = z
  .tuple([z.string().trim().min(1), z.uuid(), z.enum(['in', 'out'])])
  .transform(([name, mbid, decision]) => ({ name, mbid, decision }));
type Exception = z.infer<typeof Exception>;
type MatchedException = Exception & { artist: number | null };

/** Throws an error that names the first malformed line. */
export async function readExceptions({ exceptionsFile }: Settings): Promise<Exception[]> {
  const [header, ...lines] = (await readFile(exceptionsFile, 'utf8')).trimEnd().split(/\r?\n/);
  if (header !== HEADER) throw new Error(`${exceptionsFile}, line 1: expected "${HEADER}"`);
  return lines.map((line, index) => {
    const result = Exception.safeParse(line.split(','));
    if (result.success) return result.data;
    throw new Error(
      `${exceptionsFile}, line ${index + 2}: expected a name, a MusicBrainz ID, and "in" or "out"\n${z.prettifyError(result.error)}`,
    );
  });
}

/** Fills the table `artist_exception`. A merged artist is found through their old ID. */
export async function loadExceptions(client: Client, exceptions: Exception[]) {
  const { rows } = await client.query<MatchedException>(
    `select coalesce(artist.id, redirect.new_id) as artist, line.*
     from unnest($1::text[], $2::uuid[], $3::text[]) with ordinality
       as line (name, mbid, decision, number)
     left join artist on artist.gid = line.mbid
     left join artist_gid_redirect redirect on redirect.gid = line.mbid
     order by line.number`,
    [
      exceptions.map(({ name }) => name),
      exceptions.map(({ mbid }) => mbid),
      exceptions.map(({ decision }) => decision),
    ],
  );
  const decisions = new Map<number, Exception['decision']>();
  for (const { artist, name, mbid, decision } of rows) {
    if (artist === null) {
      console.warn(`Exception matches no artist: ${name} (${mbid})`);
      continue;
    }
    if ((decisions.get(artist) ?? decision) !== decision) {
      throw new Error(`An artist is both in and out in the exceptions file: ${name}`);
    }
    decisions.set(artist, decision);
  }
  await client.query('create unlogged table artist_exception (artist integer, decision text)');
  await client.query(
    'insert into artist_exception select * from unnest($1::integer[], $2::text[])',
    [[...decisions.keys()], [...decisions.values()]],
  );
}
