import createClient from 'openapi-fetch';
import type { paths } from './schema.gen.ts';

/** Typed by the API's OpenAPI document. `pnpm generate` rewrites the types. */
export const api = createClient<paths>();
