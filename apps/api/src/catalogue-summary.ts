// The format of the catalogue files, shared by the import and the loader:
// docs/adr/0017-ship-the-catalogue-in-the-image.md
import { z } from 'zod';

/** The day and time in the name of a MusicBrainz dump, such as "20261226-002605". */
export const DumpDate = z.string().regex(/^\d{8}-\d{6}$/);

/**
 * One file per table. A table comes after the tables it points to, with 1 exception:
 * a release group points to the release with its cover, and that release points back.
 */
export const CATALOGUE_TABLES = [
  'artist',
  'artist_connection',
  'artist_link',
  'tag',
  'artist_tag',
  'release_group',
  'release_group_artist',
  'release_group_tag',
  'release',
  'label',
  'label_link',
  'release_label',
  'redirect',
] as const;
export type CatalogueTable = (typeof CATALOGUE_TABLES)[number];

export const CatalogueSummary = z.strictObject({
  dumpDate: DumpDate,
  tables: z.record(
    z.enum(CATALOGUE_TABLES),
    z.strictObject({
      rows: z.number().int().nonnegative(),
      /** Of the uncompressed content: zlib versions compress differently. */
      sha256: z.hash('sha256'),
    }),
  ),
});
export type CatalogueSummary = z.infer<typeof CatalogueSummary>;

export const SUMMARY_FILE = 'summary.json';
/** Tab-separated `COPY` text with a header line, gzipped. */
export const tableFile = (table: CatalogueTable) => `${table}.tsv.gz`;
