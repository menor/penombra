import path from 'node:path';
import { z } from 'zod';
import { DumpDate } from '../src/catalogue-summary.ts';

const Input = z.object({
  dumpDate: DumpDate,
  DUMP_FOLDER: z.string().min(1),
  DUMP_BASE_URL: z.url({ protocol: /^https?$/ }).endsWith('/'),
  DOWNLOAD_RETRY_MS: z.coerce.number().int().positive(),
  IMPORT_OUTPUT_FOLDER: z.string().min(1),
  EXCEPTIONS_FILE: z.string().min(1),
});

export type Settings = {
  dumpDate: string;
  /** Where MusicBrainz publishes this dump. */
  dumpUrl: string;
  /** The wait before the first retry of a download. It doubles each time. */
  downloadRetryMs: number;
  /** The folder with the archives of this dump. */
  dumpFolder: string;
  /** Holds the unpacked tables during a run. The same for every dump, so a run finds old leftovers. */
  unpackFolder: string;
  /** The folder that holds the last good catalogue files. */
  outputFolder: string;
  /** The artists that are in or out by hand. */
  exceptionsFile: string;
};

/** Throws an error that names each missing or invalid setting. */
export function parseSettings(
  dumpDate: string | undefined,
  environment: NodeJS.ProcessEnv,
): Settings {
  const result = Input.safeParse({ ...environment, dumpDate });
  if (!result.success) {
    throw new Error(
      `Name a dump by its date: pnpm catalogue:import 20261226-002605\n${z.prettifyError(result.error)}`,
    );
  }
  const input = result.data;
  return {
    dumpDate: input.dumpDate,
    dumpUrl: `${input.DUMP_BASE_URL}${input.dumpDate}/`,
    downloadRetryMs: input.DOWNLOAD_RETRY_MS,
    dumpFolder: path.resolve(input.DUMP_FOLDER, input.dumpDate),
    unpackFolder: path.resolve(input.DUMP_FOLDER, 'import-unpacked'),
    outputFolder: path.resolve(input.IMPORT_OUTPUT_FOLDER),
    exceptionsFile: path.resolve(input.EXCEPTIONS_FILE),
  };
}
