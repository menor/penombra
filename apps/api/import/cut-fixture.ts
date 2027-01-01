// Hand-run only: `pnpm --filter @penombra/api fixture:cut`. Cuts the fixture from the import output.
// The fixture is a small catalogue in the same format, so the same loader reads both.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { z } from 'zod';
import { checkTables, readSummary } from '../src/catalogue-folder.ts';
import { SUMMARY_FILE, tableFile, type CatalogueTable } from '../src/catalogue-summary.ts';
import { writeCatalogueFolder } from './write-catalogue-folder.ts';

/** Picked by hand on 1 January 2027. Each of the last 7 covers cases that the others lack. */
const RELEASE_GROUPS = [
  // The home page and the smoke test use these 2.
  '0713c531-8d14-4fd2-98ec-39da40c7190c', // Everyday Is Kill
  '07fc0d08-7a05-4bf7-abbf-1007e34e54db', // BRUTALWAVE: self-released
  '170c96f8-c746-40da-8401-264a177beae9', // Dark Water: no label data
  '1883e7da-019a-4003-850b-28aee577b87f', // Synthetic Love
  '25ff51b8-d00f-4e90-91e4-b1d418cfdad8', // Even Moar Bydlowave
  '27dc7eca-d56e-4c45-8eef-75e1f73311bc', // From The Streets
  '2c7bb2ed-acbb-4dc4-aac8-37a557e5d02c', // Multitudes of Emptiness
  '55eeafc4-2400-4818-a40e-091917cb788b', // Tropical Summer / On the Rocks
  '5eccdd2b-bc53-4d75-8a06-7c7c10d2872f', // Discocalypse O.S.T.: no country
  '63f087e0-796a-47e1-9b5f-55f7f81cf319', // SaturdayMan
  '754ccb84-ad0f-43f6-813d-257969e2c5f7', // Быдловейв
  'd1b1a9b6-a78f-4cce-84fd-ce29106993f9', // Return to Alvograth: several labels
  'd83ccae7-bb10-4bdf-9413-c058e427ee2b', // Crime Wave
  '0bfbd07f-83c7-43c5-9842-861de2ad21c1', // SAINT LAURENT WOMEN'S SUMMER 23: no year, cover or tag
  '319bdc45-92f2-4802-8d68-44f381a6dcbc', // In the Air: several countries
  'dd46ab2e-e8d6-417d-a8e7-e4ec97a31649', // AKUMA II: shared by artists of the catalogue
  'e3966265-ac11-456a-8b3c-f725acde8e14', // Magnatron: a various-artists compilation
  'ff346c66-de17-4a5e-b6df-100880ee0d35', // Flower in a Hurricane: shared with artists outside it
  '50e5e88a-58e9-4911-b9f9-de83bf84d814', // Action & Romance: a band, and a merged release group
  'c3a013fd-96dc-4864-ada4-b8e7a49d220e', // Cruel Summer: no cover, but tags
];
const FIXTURE_FOLDER = fileURLToPath(new URL('../fixtures/catalogue', import.meta.url));
const EMPTY = String.raw`\N`;

const settings = z.object({ IMPORT_OUTPUT_FOLDER: z.string().min(1) }).safeParse(process.env);
if (!settings.success) throw new Error(z.prettifyError(settings.error));
const source = path.resolve(settings.data.IMPORT_OUTPUT_FOLDER);

type Row = Record<string, string>;
type Table = { header: string; rows: Row[] };

async function readTable(table: CatalogueTable): Promise<Table> {
  const content = gunzipSync(await readFile(path.join(source, tableFile(table)))).toString();
  const [header = '', ...lines] = content.trimEnd().split('\n');
  const columns = header.split('\t');
  const rows = lines.map((line) => {
    const values = line.split('\t');
    return Object.fromEntries(columns.map((column, index) => [column, values[index] ?? '']));
  });
  return { header, rows };
}

/** Keeps the rows whose value in this column is in the set. */
async function cut(table: CatalogueTable, column: string, values: Set<string | undefined>) {
  const { header, rows } = await readTable(table);
  // Without this, a misspelled column would cut the table to 0 rows.
  if (!header.split('\t').includes(column)) throw new Error(`${table} has no column ${column}`);
  return { header, rows: rows.filter((row) => values.has(row[column])) };
}

const valuesOf = (column: string, ...tables: Table[]) =>
  new Set(tables.flatMap(({ rows }) => rows.map((row) => row[column])));

const { summary } = await readSummary(path.join(source, SUMMARY_FILE));
await checkTables(source, summary);
const releaseGroups = await cut('release_group', 'mbid', new Set(RELEASE_GROUPS));
if (releaseGroups.rows.length !== RELEASE_GROUPS.length) {
  const found = valuesOf('mbid', releaseGroups);
  throw new Error(`Not in ${source}: ${RELEASE_GROUPS.filter((mbid) => !found.has(mbid))}`);
}
const releaseGroupIds = valuesOf('mbid', releaseGroups);
const releaseGroupArtists = await cut('release_group_artist', 'release_group', releaseGroupIds);
const releaseGroupTags = await cut('release_group_tag', 'release_group', releaseGroupIds);
const releases = await cut('release', 'release_group', releaseGroupIds);
const releaseLabels = await cut('release_label', 'release', valuesOf('mbid', releases));
const labels = await cut('label', 'mbid', valuesOf('label', releaseLabels));
const artists = await cut('artist', 'mbid', valuesOf('artist', releaseGroupArtists));
const artistIds = valuesOf('mbid', artists);
const artistTags = await cut('artist_tag', 'artist', artistIds);
const connections = await cut('artist_connection', 'artist', artistIds);
// An artist outside the catalogue keeps their name, without a link. The cut moves some outside.
for (const row of connections.rows) {
  if (!artistIds.has(row.connected_artist)) row.connected_artist = EMPTY;
}

const tables: Record<CatalogueTable, Table> = {
  artist: artists,
  artist_connection: connections,
  artist_link: await cut('artist_link', 'artist', artistIds),
  tag: await cut('tag', 'name', valuesOf('tag', artistTags, releaseGroupTags)),
  artist_tag: artistTags,
  release_group: releaseGroups,
  release_group_artist: releaseGroupArtists,
  release_group_tag: releaseGroupTags,
  release: releases,
  label: labels,
  label_link: await cut('label_link', 'label', valuesOf('mbid', labels)),
  release_label: releaseLabels,
  redirect: await cut('redirect', 'new_mbid', valuesOf('mbid', artists, releaseGroups, labels)),
};
const toLines = ({ header, rows }: Table) => [
  header,
  ...rows.map((row) => Object.values(row).join('\t')),
];
const fixture = await writeCatalogueFolder(
  FIXTURE_FOLDER,
  summary.dumpDate,
  Object.fromEntries(
    Object.entries(tables).map(([table, rows]) => [table, toLines(rows)]),
  ) as Record<CatalogueTable, string[]>,
);
const licence = await readFile(new URL('LICENCE.md', import.meta.url), 'utf8');
await writeFile(
  path.join(FIXTURE_FOLDER, 'LICENCE.md'),
  `This folder is a small cut of the catalogue, for tests and local development. It keeps ${RELEASE_GROUPS.length} release groups, picked by hand.\n\n${licence}`,
);
console.table(
  Object.fromEntries(Object.entries(fixture.tables).map(([table, { rows }]) => [table, { rows }])),
);
