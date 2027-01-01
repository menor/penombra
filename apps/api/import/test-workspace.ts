// Runs the import command on a synthetic dump. Each run starts a container.
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';
import { expect } from 'vitest';
import { serveFolder, syntheticExceptions, writeSyntheticDump } from './synthetic-dump.ts';

export const DATE = '20260101-000000';
export const TIMEOUT = 120_000;

/** A server with a synthetic dump, and empty folders for the downloads and the output. */
export async function createWorkspace(onFinished: (cleanUp: () => Promise<void>) => void) {
  const root = await mkdtemp(path.join(tmpdir(), 'import-test-'));
  const published = path.join(root, 'published');
  await writeSyntheticDump(published, DATE);
  const server = await serveFolder(published);
  onFinished(async () => {
    server.close();
    await rm(root, { recursive: true });
  });
  const dumps = path.join(root, 'dumps');
  const output = path.join(root, 'catalogue');
  const exceptions = path.join(root, 'exceptions.csv');
  await writeFile(exceptions, syntheticExceptions());

  /** Starts the import command, for a test that acts during the run. */
  const startImport = (...args: string[]) => {
    const env = {
      ...process.env,
      DUMP_FOLDER: dumps,
      DUMP_BASE_URL: server.url,
      IMPORT_OUTPUT_FOLDER: output,
      EXCEPTIONS_FILE: exceptions,
      DOWNLOAD_RETRY_MS: '1',
    };
    const options = { cwd: path.join(import.meta.dirname, '..'), env };
    return promisify(execFile)(process.execPath, ['import/run.ts', ...args], options);
  };
  /** Runs the import command. Never throws: a failed run has another exit code. */
  const runImport = async (...args: string[]) => finish(startImport(...args));
  const { requests, failures } = server;
  return { published, dumps, output, exceptions, requests, failures, startImport, runImport };
}

/** Waits for a run to end, also when it fails. */
export async function finish(run: Promise<{ stdout: string; stderr: string }>) {
  try {
    const { stdout, stderr } = await run;
    return { exitCode: 0, log: stdout + stderr };
  } catch (error) {
    const { code, stdout, stderr } = error as { code: number; stdout: string; stderr: string };
    return { exitCode: code, log: stdout + stderr };
  }
}

/** For `beforeAll`: 1 finished run that several tests read. */
export async function createFinishedRun() {
  const cleanUps: (() => Promise<void>)[] = [];
  const workspace = await createWorkspace((cleanUp) => cleanUps.push(cleanUp));
  const { log } = await workspace.runImport(DATE);
  expect(log).toContain('Done');
  const files = await readOutput(workspace.output);
  const cleanUp = async () => {
    for (const step of cleanUps) await step();
  };
  return { workspace, log, files, cleanUp };
}

/** The raw bytes of each output file, by name. */
export async function readOutput(folder: string) {
  const files: Record<string, Buffer> = {};
  for (const file of await readdir(folder)) {
    files[file] = await readFile(path.join(folder, file));
  }
  return files;
}

/** The rows of 1 catalogue file, by column name. An empty value is null. */
export function parseRows(file: Buffer | undefined) {
  if (!file) throw new Error('The file is missing');
  const [header = [], ...rows] = gunzipSync(file)
    .toString()
    .trimEnd()
    .split('\n')
    .map((line) => line.split('\t'));
  return rows.map((row) =>
    Object.fromEntries(
      header.map((column, index) => [column, row[index] === String.raw`\N` ? null : row[index]]),
    ),
  );
}
