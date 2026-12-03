// Rejects source files over 300 lines, so an agent can read each one whole.
// With no arguments it checks every tracked file. The pre-commit hook passes staged files.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const LIMIT = 300;
const SOURCE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
// Migrations are SQL, so SOURCE already skips them.
const EXEMPT = [/\.gen\.ts$/, /(^|\/)generated\//, /(^|\/)fixtures?\//];

/** @param {string} text */
function countLines(text) {
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

const args = process.argv.slice(2);
const files =
  args.length > 0 ? args : execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n');

const tooLong = files
  .filter((file) => SOURCE.test(file) && !EXEMPT.some((pattern) => pattern.test(file)))
  .map((file) => ({ file, lines: countLines(readFileSync(file, 'utf8')) }))
  .filter(({ lines }) => lines > LIMIT);

for (const { file, lines } of tooLong) {
  console.error(`${file}: ${lines} lines. The limit is ${LIMIT}. Split the file.`);
}
process.exitCode = tooLong.length > 0 ? 1 : 0;
