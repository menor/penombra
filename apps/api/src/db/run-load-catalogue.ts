// Run with `pnpm catalogue:load`, and by start.sh when the container starts.
// Exit codes: 0 loaded or skipped, 3 failed but the database holds an old catalogue, others failed.
import { captureException, close as closeSentry } from '@sentry/node';
import { parseConfig } from '../config.ts';
import { createCatalogue } from '../modules/catalogue/index.ts';
import { startSentry } from '../sentry.ts';
import { createDatabase } from './client.ts';
import { loadCatalogue } from './load-catalogue.ts';

const SENTRY_LIMIT_MS = 2000;
/** start.sh starts the API after this code. */
const OLD_CATALOGUE_EXIT_CODE = 3;

const config = parseConfig(process.env);
const { databaseUrl, catalogueFolder } = config;
startSentry(config);
const startedAt = performance.now();
try {
  const loaded = await loadCatalogue(databaseUrl, catalogueFolder);
  const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
  console.log(
    loaded
      ? `Loaded the catalogue in ${catalogueFolder} in ${seconds} s`
      : `The database already holds the catalogue in ${catalogueFolder}`,
  );
} catch (error) {
  console.error(`Failed to load the catalogue in ${catalogueFolder}:`, error);
  captureException(error);
  // Waits for the event to leave. Comes before the next query, which can fail too.
  if (!(await closeSentry(SENTRY_LIMIT_MS))) console.error('Sentry may not have the error');

  await using db = createDatabase(databaseUrl);
  const oldCatalogue = await createCatalogue(db).getLoadedIdentity();
  console.error(
    oldCatalogue
      ? `The database still holds catalogue ${oldCatalogue}`
      : 'The database holds no catalogue',
  );
  process.exitCode = oldCatalogue ? OLD_CATALOGUE_EXIT_CODE : 1;
}
