import { execFile, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { buffer } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import { z } from 'zod';
import { downloadFile } from './download.ts';
import type { Settings } from './settings.ts';

/** The archives of a dump, with the tables that the import needs from each. */
const ARCHIVES: Record<string, string[]> = {
  'mbdump.tar.bz2': [
    'artist',
    'artist_gid_redirect',
    'artist_type',
    'artist_credit',
    'artist_credit_name',
    'release_group',
    'release_group_gid_redirect',
    'release_group_primary_type',
    'release_group_secondary_type',
    'release_group_secondary_type_join',
    'release',
    'release_country',
    'release_unknown_country',
    'release_label',
    'label',
    'label_gid_redirect',
    'l_release_url',
    'url',
    'iso_3166_1',
    'l_area_area',
    'l_artist_artist',
    'l_artist_url',
    'l_label_url',
    'link',
    'link_type',
  ],
  'mbdump-derived.tar.bz2': ['tag', 'artist_tag', 'release_group_tag', 'release_group_meta'],
  'mbdump-cover-art-archive.tar.bz2': [
    'cover_art_archive.art_type',
    'cover_art_archive.cover_art',
    'cover_art_archive.cover_art_type',
    'cover_art_archive.release_group_cover_art',
  ],
};
export const RAW_TABLES = Object.values(ARCHIVES).flat();
const CHECKSUM_FILE = 'SHA256SUMS';
/** The version of the MusicBrainz tables that raw-tables.sql describes. */
const SCHEMA_NUMBER = 31;
/** The content of an archive's SCHEMA_SEQUENCE file. */
const SchemaSequence = z
  .string()
  .regex(/^\d+\n?$/)
  .transform(Number);
/** Enough for the first bzip2 block, which holds at most 900 kB. */
const HEAD_BYTES = 2_000_000;

/** Downloads each file that is not in the dump folder yet, 1 at a time. */
export async function downloadDump({ dumpUrl, dumpFolder, downloadRetryMs }: Settings) {
  await mkdir(dumpFolder, { recursive: true });
  for (const file of [CHECKSUM_FILE, ...Object.keys(ARCHIVES)]) {
    await downloadFile(dumpUrl + file, path.join(dumpFolder, file), downloadRetryMs);
  }
}

/** Compares each whole archive with its published SHA-256, and its schema number with ours. */
export async function verifyDump({ dumpFolder }: Settings) {
  const published = await readFile(path.join(dumpFolder, CHECKSUM_FILE), 'utf8');
  const verify = async (archive: string) => {
    const file = path.join(dumpFolder, archive);
    const hash = createHash('sha256');
    await pipeline(createReadStream(file), hash);
    if (!published.split('\n').includes(`${hash.digest('hex')} *${archive}`)) {
      throw new Error(`${file} does not match its published SHA-256. Delete it and run again.`);
    }
    const schemaNumber = await readSchemaNumber(file);
    if (schemaNumber !== SCHEMA_NUMBER) {
      throw new Error(
        `${file} has schema number ${schemaNumber}, but the import expects ${SCHEMA_NUMBER}. Check raw-tables.sql against the new schema.`,
      );
    }
  };
  await Promise.all(Object.keys(ARCHIVES).map(verify));
}

/** Reads only the start of the archive: all of `mbdump` takes over 30 minutes to unpack. */
async function readSchemaNumber(file: string) {
  const head = await buffer(createReadStream(file, { end: HEAD_BYTES - 1 }));
  // `tar` exits with an error, because the archive stops halfway. What it found still counts.
  const { stdout, error } = spawnSync('tar', ['-xjOf', '-', 'SCHEMA_SEQUENCE'], {
    input: head,
    encoding: 'utf8',
  });
  const schemaNumber = SchemaSequence.safeParse(stdout);
  if (!schemaNumber.success) {
    throw new Error(`${file}: no schema number found at its start.`, { cause: error });
  }
  return schemaNumber.data;
}

/** Unpacks the needed tables, 1 file each. The caller disposes of them. */
export async function unpackDump({ dumpFolder, unpackFolder: folder }: Settings) {
  const remove = () => rm(folder, { recursive: true, force: true });
  // A run that was killed leaves files behind.
  await remove();
  await mkdir(folder);
  const unpack = async ([archive, tables]: [string, string[]]) => {
    const members = tables.map((table) => `mbdump/${table}`);
    // `tar` fails when a table is missing from the archive.
    await promisify(execFile)('tar', [
      '-xjf',
      path.join(dumpFolder, archive),
      '-C',
      folder,
      ...members,
    ]);
  };
  // Waits for both, so no `tar` still writes while the folder is removed.
  const results = await Promise.allSettled(Object.entries(ARCHIVES).map(unpack));
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) {
    await remove();
    throw failure.reason;
  }
  return {
    pathOf: (table: string) => path.join(folder, 'mbdump', table),
    [Symbol.asyncDispose]: remove,
  };
}
