import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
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
  ],
  'mbdump-derived.tar.bz2': ['tag', 'artist_tag', 'release_group_tag'],
  'mbdump-cover-art-archive.tar.bz2': [],
};
export const RAW_TABLES = Object.values(ARCHIVES).flat();
const CHECKSUM_FILE = 'SHA256SUMS';

/** Downloads each file that is not in the dump folder yet. */
export async function downloadDump({ dumpUrl, dumpFolder }: Settings) {
  await mkdir(dumpFolder, { recursive: true });
  for (const file of [CHECKSUM_FILE, ...Object.keys(ARCHIVES)]) {
    const target = path.join(dumpFolder, file);
    if (existsSync(target)) continue;
    const response = await fetch(dumpUrl + file, { headers: { 'User-Agent': 'penombra-import' } });
    if (!response.ok || !response.body) throw new Error(`${response.url}: HTTP ${response.status}`);
    // The final name appears only once the file is complete.
    await pipeline(response.body, createWriteStream(`${target}.part`));
    await rename(`${target}.part`, target);
  }
}

/** Compares each whole archive with its published SHA-256. */
export async function verifyDump({ dumpFolder }: Settings) {
  const published = await readFile(path.join(dumpFolder, CHECKSUM_FILE), 'utf8');
  const verify = async (archive: string) => {
    const file = path.join(dumpFolder, archive);
    const hash = createHash('sha256');
    await pipeline(createReadStream(file), hash);
    if (!published.split('\n').includes(`${hash.digest('hex')} *${archive}`)) {
      throw new Error(`${file} does not match its published SHA-256. Delete it and run again.`);
    }
  };
  await Promise.all(Object.keys(ARCHIVES).map(verify));
}

/** Unpacks the needed tables, 1 file each. The caller disposes of them. */
export async function unpackDump({ dumpFolder, unpackFolder: folder }: Settings) {
  const remove = () => rm(folder, { recursive: true, force: true });
  // A run that was killed leaves files behind.
  await remove();
  await mkdir(folder);
  const unpack = async ([archive, tables]: [string, string[]]) => {
    if (tables.length === 0) return;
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
