import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateConfig, validateFloorplan } from '../src/config.js';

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

const floorplanRooms = [{ id: 'studio', label: 'Studio', entities: ['light.example'] }];

test('accepts a floor plan layout with an optional local image', () => {
  const withImage = {
    image: '/local/floorplan.png',
    rooms: { studio: { x: 10, y: 20, width: 30, height: 25 } },
  };
  assert.deepEqual(validateFloorplan(withImage, floorplanRooms), withImage);
  assert.deepEqual(
    validateFloorplan({ rooms: withImage.rooms }, floorplanRooms),
    { rooms: withImage.rooms },
  );
  assert.equal(validateFloorplan(undefined, floorplanRooms), undefined);
});

test('rejects floor plan areas that leave the plan or name an unknown room', () => {
  const area = { x: 0, y: 0, width: 10, height: 10 };
  assert.throws(() => validateFloorplan({ rooms: { kitchen: area } }, floorplanRooms), /configured room/);
  assert.throws(() => validateFloorplan({ rooms: { studio: { ...area, x: 95, width: 10 } } }, floorplanRooms));
  assert.throws(() => validateFloorplan({ rooms: { studio: { ...area, y: -1 } } }, floorplanRooms));
  assert.throws(() => validateFloorplan({ rooms: { studio: { ...area, width: 0 } } }, floorplanRooms));
  assert.throws(() => validateFloorplan({ rooms: { studio: { x: 0, y: 0 } } }, floorplanRooms));
  assert.throws(() => validateFloorplan({ rooms: [] }, floorplanRooms));
  assert.throws(() => validateFloorplan({ rooms: { studio: area }, extra: true }, floorplanRooms));
});

test('keeps floor plan images inside /local/', () => {
  const rooms = {};
  assert.throws(() => validateFloorplan({ image: 'https://example.com/plan.png', rooms }, floorplanRooms), /local/);
  assert.throws(() => validateFloorplan({ image: '/config/www/plan.png', rooms }, floorplanRooms), /local/);
  assert.throws(() => validateFloorplan({ image: '/local/../secret.png', rooms }, floorplanRooms), /local/);
  assert.throws(() => validateFloorplan({ image: '', rooms }, floorplanRooms), /local/);
  assert.throws(() => validateFloorplan({ image: '/local/a b.png', rooms }, floorplanRooms), /local/);
  assert.throws(() => validateFloorplan({ image: '/local/a\tb.png', rooms }, floorplanRooms), /local/);
  assert.throws(() => validateFloorplan({ image: 42, rooms }, floorplanRooms), /local/);
});

test('validates the decoded image path so encoded traversal is rejected', () => {
  const rooms = {};
  // Browsers resolve /local/ after percent-decoding, so these would escape if checked raw.
  assert.throws(() => validateFloorplan({ image: '/local/%2e%2e/secret.png', rooms }, floorplanRooms), /local/);
  assert.throws(() => validateFloorplan({ image: '/local/%2E%2E/secret.png', rooms }, floorplanRooms), /local/);
  // Double encoding is rejected because '%' remains after one decode.
  assert.throws(() => validateFloorplan({ image: '/local/%252e%252e/a.png', rooms }, floorplanRooms), /local/);
  // A malformed escape sequence is rejected.
  assert.throws(() => validateFloorplan({ image: '/local/%zz.png', rooms }, floorplanRooms), /local/);
});

test('stores the decoded image path and allows an encoded separator inside /local/', () => {
  const rooms = { studio: { x: 0, y: 0, width: 10, height: 10 } };
  assert.deepEqual(
    validateFloorplan({ image: '/local/a%2fb.png', rooms }, floorplanRooms),
    { image: '/local/a/b.png', rooms: { studio: { x: 0, y: 0, width: 10, height: 10 } } },
  );
});
