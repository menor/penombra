import type { Database } from '../../db/client.ts';

export type ReleaseGroup = { mbid: string; title: string; firstReleaseYear: number | null };

export type Catalogue = {
  getReleaseGroup(mbid: string): Promise<ReleaseGroup | undefined>;
};

export function createCatalogue(db: Database): Catalogue {
  return {
    getReleaseGroup: (mbid) =>
      db
        .selectFrom('release_group')
        .select(['mbid', 'title', 'first_release_year as firstReleaseYear'])
        .where('mbid', '=', mbid)
        .executeTakeFirst(),
  };
}
