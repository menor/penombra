import type { Database } from '../../db/client.ts';

export type ReleaseGroup = { mbid: string; title: string; firstReleaseYear: number | null };

export type Catalogue = {
  getReleaseGroup(mbid: string): Promise<ReleaseGroup | undefined>;
  /** The identity of the catalogue that the database holds, if it holds one. */
  getLoadedIdentity(signal?: AbortSignal): Promise<string | undefined>;
};

export function createCatalogue(db: Database): Catalogue {
  return {
    getReleaseGroup: (mbid) =>
      db
        .selectFrom('release_group')
        .select(['mbid', 'title', 'first_release_year as firstReleaseYear'])
        .where('mbid', '=', mbid)
        .executeTakeFirst(),
    getLoadedIdentity: async (signal) => {
      const query = db.selectFrom('loaded_catalogue').select('identity');
      return (await query.executeTakeFirst({ signal }))?.identity;
    },
  };
}
