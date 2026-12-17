// Run with `pnpm generate`. Writes the committed OpenAPI document. Opens no database connection.
import { writeFile } from 'node:fs/promises';
import { createApp } from '../src/app.ts';
import { parseConfig } from '../src/config.ts';

const { app } = createApp(parseConfig(process.env));
const response = await app.request('/api/openapi.json');
await writeFile(
  new URL('../openapi.json', import.meta.url),
  JSON.stringify(await response.json(), null, 2),
);
