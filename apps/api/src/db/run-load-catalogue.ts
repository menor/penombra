// Run with `pnpm catalogue:load`, and by start.sh when the container starts.
import { parseConfig } from '../config.ts';
import { loadCatalogue } from './load-catalogue.ts';

const { databaseUrl, catalogueFolder } = parseConfig(process.env);
const startedAt = performance.now();
const loaded = await loadCatalogue(databaseUrl, catalogueFolder);
const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
console.log(
  loaded
    ? `Loaded the catalogue in ${catalogueFolder} in ${seconds} s`
    : `The database already holds the catalogue in ${catalogueFolder}`,
);
