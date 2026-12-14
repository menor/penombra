import { Kysely, PostgresDialect, sql } from 'kysely';
import { Pool } from 'pg';
import type { DB } from './types.gen.ts';

export type Database = Kysely<DB>;

/** Opens no connection until the first query. */
export function createDatabase(databaseUrl: string): Database {
  // pg waits forever by default.
  const pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 5000 });
  // Without a listener, an idle connection that drops crashes the process.
  pool.on('error', (error) => console.error('Idle database connection failed:', error));
  return new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
}

/** Answers within 3 seconds, even when the database goes silent on an open connection. */
export async function isDatabaseUp(db: Database): Promise<boolean> {
  try {
    await sql`select 1`.execute(db, { signal: AbortSignal.timeout(3000) });
    return true;
  } catch (error) {
    console.error('Health check query failed:', error);
    return false;
  }
}
