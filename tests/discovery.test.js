import assert from 'node:assert/strict';
import { test } from 'node:test';
import { discoverRooms } from '../src/discovery.js';

test('discovers entity and device areas in precedence order', () => {
  const rooms = discoverRooms({
    areas: { room: { area_id: 'room', name: 'Room' }, studio: { area_id: 'studio', name: 'Studio' } },
    devices: { device: { area_id: 'room' } },
    entities: {
      'light.example': { device_id: 'device', area_id: 'studio' },
      'sensor.example': { device_id: 'device' },
      'light.hidden': { hidden: true },
    },
    states: { 'light.example': {}, 'sensor.example': {}, 'light.hidden': {}, 'cover.example': {} },
  });
  assert.deepEqual(rooms.map(({ id, entities }) => [id, entities.map((entity) => entity.id)]), [
    ['area-room', ['sensor.example']], ['area-studio', ['light.example']], ['unassigned', ['cover.example']],
  ]);
});

test('skips diagnostic and config entities but keeps normal ones in the same area', () => {
  const rooms = discoverRooms({
    areas: { sample: { area_id: 'sample', name: 'Sample room' } },
    entities: {
      'light.example_lamp': { area_id: 'sample' },
      'sensor.example_temperature': { area_id: 'sample', entity_category: 'diagnostic' },
      'switch.example_switch': { area_id: 'sample', entity_category: 'config' },
    },
    states: { 'light.example_lamp': {}, 'sensor.example_temperature': {}, 'switch.example_switch': {} },
  });
  assert.deepEqual(rooms.map(({ label, entities }) => [label, entities.map((entity) => entity.id)]), [
    ['Sample room', ['light.example_lamp']],
  ]);
});

test('returns no rooms for an empty home', () => {
  assert.deepEqual(discoverRooms({}), []);
});

test('drops an entity once its state disappears', () => {
  const before = discoverRooms({
    entities: { 'light.example_lamp': {} },
    states: { 'light.example_lamp': { attributes: {} } },
  });
  assert.deepEqual(before.map((room) => room.entities.map((entity) => entity.id)), [['light.example_lamp']]);
  assert.deepEqual(discoverRooms({ entities: { 'light.example_lamp': {} }, states: {} }), []);
});

test('lists each entity in exactly one room', () => {
  const rooms = discoverRooms({
    areas: {
      first: { area_id: 'first', name: 'First room' },
      second: { area_id: 'second', name: 'Second room' },
    },
    entities: { 'light.example_lamp': { area_id: 'first' } },
    states: { 'light.example_lamp': { attributes: {} } },
  });
  const ids = rooms.flatMap((room) => room.entities.map((entity) => entity.id));
  assert.deepEqual(ids, ['light.example_lamp']);
});
