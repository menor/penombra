import { copyFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { expect, onTestFinished, test } from 'vitest';
import { DROPPED_AFTER } from './synthetic-dump.ts';
import { createWorkspace, DATE, TIMEOUT } from './test-workspace.ts';

// Tests how the import command survives a bad connection. The dump is synthetic.

const ARCHIVE = 'mbdump-derived.tar.bz2';

test.concurrent(
  'a dropped download resumes where it stopped',
  { timeout: TIMEOUT },
  async (context) => {
    const { requests, failures, runImport } = await createWorkspace(context.onTestFinished);
    failures[ARCHIVE] = ['drop'];

    const { exitCode } = await runImport(DATE);

    // The run checks each archive's SHA-256, so the 2 parts fit together.
    expect(exitCode).toBe(0);
    const ranges = requests.filter(({ url }) => url.endsWith(ARCHIVE)).map(({ range }) => range);
    expect(ranges).toEqual([undefined, `bytes=${DROPPED_AFTER}-`]);
  },
);

test.concurrent(
  'a busy or broken server that recovers only delays the run',
  { timeout: TIMEOUT },
  async (context) => {
    const { requests, failures, runImport } = await createWorkspace(context.onTestFinished);
    failures[ARCHIVE] = ['429', '502', '503'];

    const { exitCode } = await runImport(DATE);

    expect(exitCode).toBe(0);
    expect(requests.filter(({ url }) => url.endsWith(ARCHIVE))).toHaveLength(4);
  },
);

test.concurrent(
  'a server that stays busy stops the run, and the next run resumes the download',
  { timeout: TIMEOUT },
  async (context) => {
    const { requests, failures, runImport } = await createWorkspace(context.onTestFinished);
    failures[ARCHIVE] = ['drop', ...Array<'503'>(6).fill('503')];

    const stopped = await runImport(DATE);

    expect(stopped.exitCode).toBe(1);
    expect(stopped.log).toMatch(/mbdump-derived\.tar\.bz2: gave up after 7 attempts/);
    const waits = [...stopped.log.matchAll(/Next try in (.+) s/g)].map(([, wait]) => Number(wait));
    expect(waits).toEqual([0.001, 0.002, 0.004, 0.008, 0.016, 0.032]);
    const requestsBefore = requests.length;

    expect(await runImport(DATE)).toMatchObject({ exitCode: 0 });
    expect(requests[requestsBefore]).toMatchObject({
      url: `/${DATE}/${ARCHIVE}`,
      range: `bytes=${DROPPED_AFTER}-`,
    });
  },
);

test.concurrent(
  'a run that was killed after the last byte finishes the download',
  { timeout: TIMEOUT },
  async (context) => {
    const { published, dumps, runImport } = await createWorkspace(context.onTestFinished);
    await mkdir(path.join(dumps, DATE), { recursive: true });
    await copyFile(path.join(published, DATE, ARCHIVE), path.join(dumps, DATE, `${ARCHIVE}.part`));

    expect(await runImport(DATE)).toMatchObject({ exitCode: 0 });
  },
);

test('a dump that the server does not have stops the run at once', async () => {
  const { requests, runImport } = await createWorkspace(onTestFinished);

  const { exitCode, log } = await runImport('20250101-000000');

  expect(exitCode).toBe(1);
  expect(log).toMatch(/HTTP 404/);
  expect(requests).toHaveLength(1);
  // It names the tool, and holds no personal details.
  expect(requests[0]?.userAgent).toBe('penombra-import');
});
