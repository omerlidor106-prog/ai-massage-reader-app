// The offline copy (sw.js) must list every file the app needs, and only files that exist.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const listed = [...sw.matchAll(/^\s*'([^']+)',$/gm)].map((m) => m[1]).filter((f) => f !== './');

const walk = (dir) => readdirSync(join(root, dir)).flatMap((f) => {
  const p = join(dir, f);
  return statSync(join(root, p)).isDirectory() ? walk(p) : [p];
});

test('every listed file exists', () => {
  for (const f of listed) assert.ok(existsSync(join(root, f)), `missing: ${f}`);
});
test('every app script is listed', () => {
  for (const f of walk('js')) assert.ok(listed.includes(f), `not in sw.js: ${f}`);
});
