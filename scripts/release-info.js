#!/usr/bin/env node
// Helpers for .github/workflows/release.yml. Not part of the distributed bundle.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function versionFromTag(tag) {
  const match = /^v(\d+\.\d+\.\d+)$/.exec(tag);
  if (!match) throw new Error(`${tag} is not a release tag. Use v<major>.<minor>.<patch>.`);
  return match[1];
}

export function assertTagMatchesVersion(tag, version) {
  const tagged = versionFromTag(tag);
  if (tagged !== version) {
    throw new Error(`Tag ${tag} does not match the package.json version ${version}.`);
  }
}

export function extractReleaseNotes(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const heading = new RegExp(`^## \\[${version.replaceAll('.', '\\.')}\\]`);
  const start = lines.findIndex((line) => heading.test(line));
  if (start === -1) throw new Error(`CHANGELOG.md has no "## [${version}]" section.`);
  let end = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  if (end === -1) end = lines.length;
  const notes = lines.slice(start + 1, end).join('\n').trim();
  if (!notes) throw new Error(`CHANGELOG.md section "## [${version}]" is empty.`);
  return `${notes}\n`;
}

function run([command, argument]) {
  const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  if (command === 'check-tag' && argument) {
    assertTagMatchesVersion(argument, packageJson.version);
    return `Tag ${argument} matches the package.json version ${packageJson.version}.`;
  }
  if (command === 'notes' && !argument) {
    const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');
    return extractReleaseNotes(changelog, packageJson.version);
  }
  throw new Error('Usage: node scripts/release-info.js check-tag <tag> | notes');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try {
    process.stdout.write(`${run(process.argv.slice(2))}\n`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
