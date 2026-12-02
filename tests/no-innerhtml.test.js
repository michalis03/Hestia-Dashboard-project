import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repository = fileURLToPath(new URL('..', import.meta.url));
const sourceDirectory = join(repository, 'src');

// Files allowed to assign markup as a string. Empty on purpose: no view may do
// it, and a plain literal is already allowed everywhere by the pattern below.
const ALLOWLIST = [];

// A literal assignment is a single- or double-quoted string with no escapes on
// one line, for example `node.innerHTML = '';`.
const LITERAL_ASSIGNMENT = /\.innerHTML\s*=\s*(['"])(?:(?!\1)[^\\\n])*\1\s*;?\s*$/;

function sourceFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(path));
    else if (entry.isFile() && entry.name.endsWith('.js')) files.push(path);
  }
  return files;
}

function violationsIn(path) {
  const name = relative(repository, path);
  const found = [];
  readFileSync(path, 'utf8').split('\n').forEach((line, index) => {
    if (!line.includes('innerHTML')) return;
    if (LITERAL_ASSIGNMENT.test(line.trimEnd())) return;
    found.push(`${name}:${index + 1}: ${line.trim()}`);
  });
  return found;
}

test('src assigns markup only as a plain literal, never dynamically', () => {
  const violations = [];
  for (const path of sourceFiles(sourceDirectory)) {
    if (ALLOWLIST.includes(relative(repository, path))) continue;
    violations.push(...violationsIn(path));
  }
  assert.deepEqual(
    violations,
    [],
    `Dynamic markup assignment found. Build nodes with src/dom.js instead:\n${violations.join('\n')}`,
  );
});
