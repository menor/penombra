// Prints the initial JavaScript of the built web app, gzipped, as a Markdown table.
// Initial means every script that index.html loads or preloads. Run `pnpm build` first.
// Never fails on size: the S4 limit in plan.md becomes a check in Phase 7.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const dist = new URL('../apps/web/dist/', import.meta.url);
const html = readFileSync(new URL('index.html', dist), 'utf8');
const scripts = [...html.matchAll(/(?:src|href)="\/([^"]+\.js)"/g)].map(([, path]) => path ?? '');
if (scripts.length === 0) throw new Error('index.html loads no script');

const rows = scripts.map((path) => ({
  path,
  bytes: gzipSync(readFileSync(new URL(path, dist))).length,
}));
const total = rows.reduce((sum, { bytes }) => sum + bytes, 0);

/** @param {number} bytes */
const kilobytes = (bytes) => `${(bytes / 1000).toFixed(1)} KB`;

console.log(`## Initial JavaScript: ${kilobytes(total)} gzipped

S4 target: under 200 KB. This report never fails on size.

| File | Gzipped |
|---|---|
${rows.map(({ path, bytes }) => `| ${path} | ${kilobytes(bytes)} |`).join('\n')}`);
