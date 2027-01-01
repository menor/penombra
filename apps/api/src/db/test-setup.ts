import { parseConfig } from '../config.ts';
import { createDatabase } from './client.ts';
import { loadCatalogue } from './load-catalogue.ts';
import { migrate } from './migrate.ts';

/** Vitest runs this once, before all tests. It needs `pnpm db:up`. */
export default async function setup() {
  const { databaseUrl, catalogueFolder } = parseConfig(process.env);
  await using db = createDatabase(databaseUrl);
  await migrate(db);
  await loadCatalogue(databaseUrl, catalogueFolder);
}
