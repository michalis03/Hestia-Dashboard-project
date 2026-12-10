import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateConfig, validateFloorplan } from '../src/config.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readme = readFileSync(join(root, 'README.md'), 'utf8');

function fenced(language) {
  const match = readme.match(new RegExp(`\`\`\`${language}\\n([\\s\\S]*?)\\n\`\`\``));
  assert.ok(match, `the README has a ${language} block`);
  return match[1];
}

function headings(markdown) {
  return [...markdown.matchAll(/^#{1,6}\s+(.+)$/gm)].map((match) => match[1]);
}

// GitHub's heading slug: lower case, punctuation dropped, spaces to hyphens.
function slug(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[`*_]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-');
}

test('the README configuration example validates against the schema', () => {
  const example = JSON.parse(fenced('json'));
  assert.equal(example.type, 'custom:hestia-community');
  const hestia = validateConfig(example.hestia);
  assert.equal(hestia.version, 3);
  assert.ok(hestia.rooms.length > 0);
  if (example.floorplan !== undefined) {
    assert.doesNotThrow(() => validateFloorplan(example.floorplan, hestia.rooms));
  }
});

test('every image referenced by the README exists and is synthetic', () => {
  const images = [...readme.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)];
  assert.ok(images.length > 0, 'the README shows at least one image');
  const badge = 'https://my.home-assistant.io/badges/marketplace_repository.svg';
  for (const [, alt, path] of images) {
    if (path === badge) continue;
    assert.doesNotMatch(path, /^https?:/i, `${path} is a local asset`);
    assert.doesNotMatch(path, /\b(?:light|switch|sensor|binary_sensor|climate|media_player)\./);
    const file = join(root, path);
    assert.ok(existsSync(file), `${path} exists`);
    const asset = readFileSync(file, 'utf8');
    assert.match(asset, /synthetic/i, `${path} says it is synthetic`);
    assert.doesNotMatch(asset, /\b\d{1,3}(?:\.\d{1,3}){3}\b/, `${path} has no IP address`);
    assert.doesNotMatch(asset, /<image\b/, `${path} has no embedded bitmap`);
    assert.match(alt, /synthetic/i, `${path} has a synthetic caption`);
  }
  assert.match(readme, /\*Synthetic preview[^\n]*not a screenshot of a live Home Assistant installation\.\*/);
});

test('every internal anchor in the README resolves', () => {
  const available = new Set(headings(readme).map(slug));
  const links = [...readme.matchAll(/\]\(#([^)]+)\)/g)].map((match) => match[1]);
  assert.ok(links.length > 0, 'the README has internal links');
  for (const link of links) {
    assert.ok(available.has(link), `#${link} matches a heading`);
  }
});
