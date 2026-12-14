import { parseConfig } from '../config.ts';
import { createDatabase } from './client.ts';
import { migrate } from './migrate.ts';
import { seed } from './seed.ts';

/** Vitest runs this once, before all tests. It needs `pnpm db:up`. */
export default async function setup() {
  await using db = createDatabase(parseConfig(process.env).databaseUrl);
  await migrate(db);
  await seed(db);
}
