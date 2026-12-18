// Run with `pnpm db:migrate`, and by start.sh when the container starts.
import { parseConfig } from '../config.ts';
import { createDatabase } from './client.ts';
import { migrate } from './migrate.ts';

await using db = createDatabase(parseConfig(process.env).databaseUrl);
const migrations = await migrate(db);
console.log(migrations.length > 0 ? `Migrated: ${migrations.join(', ')}` : 'Already up to date');
