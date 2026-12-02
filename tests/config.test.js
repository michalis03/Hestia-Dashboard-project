import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateConfig } from '../src/config.js';

test('validates a version 1 document and migrates it to version 2', () => {
  const config = { version: 1, rooms: [{ id: 'studio', label: 'Studio', entities: ['light.example'] }] };
  const parsed = validateConfig(config);
  assert.deepEqual(parsed, { ...config, version: 2 });
  assert.equal(config.version, 1);
  assert.notEqual(parsed.rooms[0], config.rooms[0]);
  assert.deepEqual(validateConfig({ version: 1, rooms: [] }).rooms, []);
});

test('rejects unsupported versions, extra fields and duplicate bindings', () => {
  assert.throws(() => validateConfig({ version: 3, rooms: [] }));
  assert.throws(() => validateConfig({ version: 1, rooms: [], extra: 'discard' }));
  assert.throws(() => validateConfig({ version: 1, rooms: [
    { id: 'studio', label: 'Studio', entities: ['light.example', 'light.example'] },
  ] }));
});

test('accepts a version 2 room icon and rejects anything that is not mdi', () => {
  const config = { version: 2, rooms: [
    { id: 'studio', label: 'Studio', entities: ['light.example'], icon: 'mdi:sofa' },
  ] };
  assert.deepEqual(validateConfig(config), config);
  assert.throws(() => validateConfig({ version: 2, rooms: [
    { id: 'studio', label: 'Studio', entities: ['light.example'], icon: 'sofa' },
  ] }), /mdi:home/);
  assert.throws(() => validateConfig({ version: 2, rooms: [
    { id: 'studio', label: 'Studio', entities: ['light.example'], icon: 'mdi:Sofa' },
  ] }));
  assert.throws(() => validateConfig({ version: 2, rooms: [
    { id: 'studio', label: 'Studio', entities: ['light.example'], colour: 'red' },
  ] }));
});
