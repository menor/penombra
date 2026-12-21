import { readdir, readFile } from 'node:fs/promises';
import { sql } from 'kysely';
import { Migrator, type Migration, type MigrationProvider } from 'kysely/migration';
import type { Database } from './client.ts';

const MIGRATIONS_URL = new URL('../../migrations/', import.meta.url);

// One migration per .sql file, forward only: docs/adr/0010-kysely-on-pg-with-sql-migrations.md
const sqlFiles: MigrationProvider = {
  async getMigrations() {
    const migrations: Record<string, Migration> = {};
    for (const file of await readdir(MIGRATIONS_URL)) {
      if (!file.endsWith('.sql')) continue;
      const text = await readFile(new URL(file, MIGRATIONS_URL), 'utf8');
      // With no parameters, pg sends the whole file as one query, however many statements it has.
      migrations[file] = { up: async (db) => void (await sql.raw(text).execute(db)) };
    }
    return migrations;
  },
};

/** Runs each new migration and returns the names of those that ran. */
export async function migrate(db: Database): Promise<string[]> {
  const migrator = new Migrator({ db, provider: sqlFiles });
  // After a rollback the database holds migrations that this version doesn't know.
  // `migrateToLatest` then refuses to run, so skip it when there is nothing to do.
  // It still refuses a version with a migration of its own to run: deploys go forward only.
  const known = await migrator.getMigrations();
  if (known.every(({ executedAt }) => executedAt)) return [];
  const { error, results = [] } = await migrator.migrateToLatest();
  if (error) throw error;
  return results.map(({ migrationName }) => migrationName);
}
