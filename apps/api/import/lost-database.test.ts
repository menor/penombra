import { execFile } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { promisify } from 'node:util';
import { expect, onTestFinished, test } from 'vitest';
import { createWorkspace, DATE, finish, readOutput, TIMEOUT } from './test-workspace.ts';

// Tests a run that loses its database halfway, as when Docker stops. The dump is synthetic.

test(
  'a lost database stops the run, removes the unpacked tables and keeps the last good output',
  { timeout: TIMEOUT },
  async () => {
    const { dumps, output, startImport, runImport } = await createWorkspace(onTestFinished);
    expect(await runImport(DATE)).toMatchObject({ exitCode: 0 });
    const before = await readOutput(output);

    const run = startImport(DATE);
    let log = '';
    let killed: Promise<unknown> | undefined;
    run.child.stdout?.on('data', (text: string) => {
      log += text;
      const container = /^Container: (.+)$/m.exec(log)?.[1];
      if (container && log.includes('Load the tables...')) {
        killed ??= promisify(execFile)('docker', ['kill', container]);
      }
    });
    const failed = await finish(run);
    await killed;

    expect(failed.exitCode).toBe(1);
    // An error that nobody handles ends the process before it can clean up.
    expect(failed.log).not.toMatch(/Unhandled/);
    expect(await readdir(dumps)).toEqual([DATE]);
    expect(await readOutput(output)).toEqual(before);
  },
);
