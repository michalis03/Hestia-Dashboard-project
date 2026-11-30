import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import en from '../src/translations/en.json' with { type: 'json' };
import { localize } from '../src/localize.js';

test('falls back to English without a locale or for an unknown language', () => {
  assert.equal(localize(undefined, 'card.missingEntity'), 'Missing entity');
  assert.equal(localize({}, 'card.missingEntity'), 'Missing entity');
  assert.equal(localize({ locale: { language: 'fr' } }, 'card.missingEntity'), 'Missing entity');
});

test('picks the language from hass.locale.language', () => {
  assert.equal(
    localize({ locale: { language: 'el' } }, 'card.missingEntity'),
    'Μη διαθέσιμη οντότητα',
  );
  assert.equal(
    localize({ locale: { language: 'el-GR' } }, 'card.missingEntity'),
    'Μη διαθέσιμη οντότητα',
  );
});

test('interpolates parameters', () => {
  assert.equal(
    localize(undefined, 'card.toggleLabel', { name: 'Example lamp' }),
    'Toggle Example lamp',
  );
  assert.equal(
    localize({ locale: { language: 'el' } }, 'card.toggleLabel', { name: 'Λυχνία' }),
    'Εναλλαγή Λυχνία',
  );
});

test('returns the key when it is missing everywhere', () => {
  assert.equal(localize(undefined, 'card.unknownKey'), 'card.unknownKey');
});

test('every English key exists in every other translation file', () => {
  const directory = new URL('../src/translations/', import.meta.url);
  const files = readdirSync(directory).filter((name) => name.endsWith('.json') && name !== 'en.json');
  assert.ok(files.length > 0, 'at least one translation file besides English');
  for (const file of files) {
    const translation = JSON.parse(readFileSync(new URL(file, directory), 'utf8'));
    for (const key of Object.keys(en)) {
      assert.ok(Object.hasOwn(translation, key), `${file} is missing ${key}`);
    }
  }
});
