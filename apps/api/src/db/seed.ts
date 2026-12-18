import releaseGroups from '../../fixtures/release-groups.json' with { type: 'json' };
import { sql } from 'kysely';
import type { Database } from './client.ts';

/** Loads the fixture and returns its row count. Safe to rerun. */
export async function seed(db: Database): Promise<number> {
  await db
    .insertInto('release_group')
    .values(releaseGroups)
    .onConflict((conflict) =>
      conflict
        .column('mbid')
        .doUpdateSet(({ ref }) => ({
          title: ref('excluded.title'),
          first_release_year: ref('excluded.first_release_year'),
        }))
        // Leaves equal rows alone, so a container restart writes nothing.
        .where(
          sql<boolean>`(release_group.title, release_group.first_release_year)
            is distinct from (excluded.title, excluded.first_release_year)`,
        ),
    )
    .execute();
  return releaseGroups.length;
}
