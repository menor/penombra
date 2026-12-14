// Run with `pnpm db:seed`.
import { parseConfig } from '../config.ts';
import { createDatabase } from './client.ts';
import { seed } from './seed.ts';

await using db = createDatabase(parseConfig(process.env).databaseUrl);
console.log(`Loaded ${await seed(db)} release groups`);
