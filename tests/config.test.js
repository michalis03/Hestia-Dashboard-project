import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateConfig } from '../src/config.js';

test('validates and copies a versioned document', () => {
  const config = { version: 1, rooms: [{ id: 'studio', label: 'Studio', entities: ['light.example'] }] };
  const parsed = validateConfig(config);
  assert.deepEqual(parsed, config);
  assert.notEqual(parsed.rooms[0], config.rooms[0]);
  assert.deepEqual(validateConfig({ version: 1, rooms: [] }).rooms, []);
});

test('rejects unsupported versions, extra fields and duplicate bindings', () => {
  assert.throws(() => validateConfig({ version: 2, rooms: [] }));
  assert.throws(() => validateConfig({ version: 1, rooms: [], extra: 'discard' }));
  assert.throws(() => validateConfig({ version: 1, rooms: [
    { id: 'studio', label: 'Studio', entities: ['light.example', 'light.example'] },
  ] }));
});
