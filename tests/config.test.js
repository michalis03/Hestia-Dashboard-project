import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateConfig, validateFloorplan } from '../src/config.js';

test('validates a version 1 document and migrates it to version 3', () => {
  const config = { version: 1, rooms: [{ id: 'studio', label: 'Studio', entities: ['light.example'] }] };
  const parsed = validateConfig(config);
  assert.deepEqual(parsed, { ...config, version: 3 });
  assert.equal(config.version, 1);
  assert.notEqual(parsed.rooms[0], config.rooms[0]);
  assert.deepEqual(validateConfig({ version: 1, rooms: [] }).rooms, []);
});

test('migrates a version 2 document keeping room order, icons and entities', () => {
  const config = {
    version: 2,
    rooms: [
      {
        id: 'sample-kitchen',
        label: 'Sample kitchen',
        entities: ['light.example_ceiling'],
        icon: 'mdi:silverware-fork-knife',
      },
      {
        id: 'sample-room',
        label: 'Sample room',
        entities: ['light.example_lamp', 'sensor.example_temperature'],
      },
    ],
  };
  const parsed = validateConfig(config);
  assert.equal(parsed.version, 3);
  assert.deepEqual(parsed.rooms.map((room) => [room.id, room.label, room.icon]), [
    ['sample-kitchen', 'Sample kitchen', 'mdi:silverware-fork-knife'],
    ['sample-room', 'Sample room', undefined],
  ]);
  assert.deepEqual(parsed.rooms[1].entities, ['light.example_lamp', 'sensor.example_temperature']);
  assert.notEqual(parsed.rooms, config.rooms);
});

test('accepts a version 3 room list with no app fields', () => {
  assert.deepEqual(validateConfig({ version: 3, rooms: [] }), { version: 3, rooms: [] });
});

test('accepts and keeps every version 3 app field', () => {
  const config = {
    version: 3,
    rooms: [{ id: 'sample-room', label: 'Sample room', entities: ['light.example_lamp'] }],
    theme: 'olive',
    webFonts: true,
    weather: 'weather.example_home',
    shoppingList: 'todo.example_shopping',
    mediaPlayer: 'media_player.example_speaker',
    announcements: { target: 'notify.example_phone', phrases: ['Dinner is ready'] },
    moods: [
      {
        name: 'Reading', icon: 'mdi:book-open', colour: '#a33d12', service: 'light.turn_on', confirm: true,
      },
      {
        name: 'Evening', icon: 'mdi:weather-sunset', colour: '#5f5144', script: 'script.example_evening',
      },
    ],
    watchList: ['sensor.example_battery', 'binary_sensor.example_door'],
    houseEmpty: 'input_boolean.example_house_empty',
    presence: { person: 'person.example_mike', user: 'Sample user' },
    ambient: { mode: 'on', idleSeconds: 30 },
    plan: {
      rooms: [{ room: 'sample-room', points: [[10, 10], [40, 10], [40, 40], [10, 40]] }],
      walls: [{ points: [[0, 0], [100, 0]] }],
      devices: [{ entity: 'light.example_lamp', x: 25, y: 25 }],
      doors: [{ x: 40, y: 25 }],
      fixtures: [{ kind: 'Sofa', x: 20, y: 30 }],
    },
  };
  const parsed = validateConfig(config);
  assert.deepEqual(parsed, config);
  assert.notEqual(parsed, config);
  assert.notEqual(parsed.plan, config.plan);
});

test('accepts every optional app field absent, individually and together', () => {
  const rooms = [{ id: 'sample-room', label: 'Sample room', entities: ['light.example_lamp'] }];
  const optional = {
    theme: 'sky',
    webFonts: false,
    weather: 'weather.example_home',
    shoppingList: 'todo.example_shopping',
    mediaPlayer: 'media_player.example_speaker',
    announcements: { target: 'notify.example_phone' },
    moods: [],
    watchList: [],
    houseEmpty: 'input_boolean.example_house_empty',
    presence: { person: 'person.example_mike', user: 'Sample user' },
    ambient: {},
    plan: {},
  };
  assert.deepEqual(validateConfig({ version: 3, rooms }), { version: 3, rooms });
  for (const [key, value] of Object.entries(optional)) {
    const config = { version: 3, rooms, [key]: value };
    assert.deepEqual(validateConfig(config), config);
  }
});

test('rejects unsupported versions, unknown fields and duplicate bindings', () => {
  assert.throws(() => validateConfig({ version: 4, rooms: [] }));
  assert.throws(() => validateConfig({ version: 1, rooms: [], extra: 'discard' }));
  assert.throws(() => validateConfig({ version: 3, rooms: [], extra: 'discard' }));
  assert.throws(() => validateConfig({ version: 1, rooms: [
    { id: 'studio', label: 'Studio', entities: ['light.example', 'light.example'] },
  ] }));
  assert.throws(() => validateConfig({ version: 3, rooms: [
    { id: 'studio', label: 'Studio', entities: ['light.example'] },
    { id: 'studio', label: 'Second studio', entities: [] },
  ] }));
});

test('accepts a version 2 room icon and rejects anything that is not mdi', () => {
  const config = {
    version: 2,
    rooms: [{ id: 'studio', label: 'Studio', entities: ['light.example'], icon: 'mdi:sofa' }],
  };
  assert.deepEqual(validateConfig(config), { ...config, version: 3 });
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

const rooms = [{ id: 'sample-room', label: 'Sample room', entities: ['light.example_lamp'] }];
const base = { version: 3, rooms };

test('rejects app fields that do not match their shape', () => {
  assert.throws(() => validateConfig({ ...base, theme: 'sunrise' }), /eight Hestia themes/);
  assert.throws(() => validateConfig({ ...base, theme: 3 }), /eight Hestia themes/);
  assert.throws(() => validateConfig({ ...base, webFonts: 'yes' }), /true or false/);
  assert.throws(() => validateConfig({ ...base, weather: 'Home weather' }), /`weather`/);
  assert.throws(() => validateConfig({ ...base, shoppingList: 'todo' }), /`shoppingList`/);
  assert.throws(() => validateConfig({ ...base, mediaPlayer: 'media_player' }), /`mediaPlayer`/);
  assert.throws(() => validateConfig({ ...base, houseEmpty: 'House empty' }), /`houseEmpty`/);
});

test('validates the ambient setting', () => {
  assert.deepEqual(validateConfig({ ...base, ambient: {} }), { ...base, ambient: {} });
  assert.deepEqual(validateConfig({ ...base, ambient: { mode: 'auto' } }), { ...base, ambient: { mode: 'auto' } });
  assert.deepEqual(
    validateConfig({ ...base, ambient: { mode: 'off', idleSeconds: 300 } }),
    { ...base, ambient: { mode: 'off', idleSeconds: 300 } },
  );
  assert.throws(() => validateConfig({ ...base, ambient: 'on' }), /`ambient`/);
  assert.throws(() => validateConfig({ ...base, ambient: { mode: 'always' } }), /ambient mode/);
  assert.throws(() => validateConfig({ ...base, ambient: { idleSeconds: 4 } }), /idleSeconds/);
  assert.throws(() => validateConfig({ ...base, ambient: { idleSeconds: 3601 } }), /idleSeconds/);
  assert.throws(() => validateConfig({ ...base, ambient: { idleSeconds: 30.5 } }), /idleSeconds/);
  assert.throws(() => validateConfig({ ...base, ambient: { idleSeconds: '30' } }), /idleSeconds/);
  assert.throws(() => validateConfig({ ...base, ambient: { extra: true } }), /`ambient`/);
});

test('rejects announcements without a target or with extra fields', () => {
  assert.throws(() => validateConfig({ ...base, announcements: {} }), /announcements/);
  assert.throws(() => validateConfig({ ...base, announcements: { target: '' } }), /target/);
  assert.throws(() => validateConfig({ ...base, announcements: { target: 'notify.example_phone', extra: true } }));
  assert.throws(() => validateConfig({
    ...base, announcements: { target: 'notify.example_phone', phrases: 'Hello' },
  }), /phrases/);
  assert.throws(() => validateConfig({ ...base, announcements: {
    target: 'notify.example_phone', phrases: ['a'.repeat(201)],
  } }), /phrases/);
});

test('accepts a mood with a service or a script and rejects a mood with neither or both', () => {
  const mood = { name: 'Reading', icon: 'mdi:book-open', colour: '#a33d12' };
  assert.doesNotThrow(() => validateConfig({
    ...base, moods: [{ ...mood, service: 'light.turn_on' }],
  }));
  assert.doesNotThrow(() => validateConfig({
    ...base, moods: [{ ...mood, script: 'script.example_evening' }],
  }));
  assert.throws(() => validateConfig({ ...base, moods: [mood] }), /either a service or a script/);
  assert.throws(() => validateConfig({
    ...base, moods: [{ ...mood, service: 'light.turn_on', script: 'script.example_evening' }],
  }), /either a service or a script/);
});

test('rejects moods that are malformed', () => {
  assert.throws(() => validateConfig({ ...base, moods: 'Reading' }), /`moods`/);
  assert.throws(() => validateConfig({ ...base, moods: [{ name: 'Reading' }] }), /mdi: icon/);
  assert.throws(() => validateConfig({ ...base, moods: [{
    name: 'Reading', icon: 'book', colour: '#a33d12', service: 'light.turn_on',
  }] }), /mdi: icon/);
  assert.throws(() => validateConfig({ ...base, moods: [{
    name: 'Reading', icon: 'mdi:book-open', colour: 'terracotta', service: 'light.turn_on',
  }] }), /colour/);
  assert.throws(() => validateConfig({ ...base, moods: [{
    name: 'Reading', icon: 'mdi:book-open', colour: '#a33d12', service: 'light',
  }] }), /light\.turn_on/);
  assert.throws(() => validateConfig({ ...base, moods: [{
    name: 'Reading', icon: 'mdi:book-open', colour: '#a33d12', script: 'scene.example_evening',
  }] }), /script entity/);
  assert.throws(() => validateConfig({ ...base, moods: [{
    name: 'Reading', icon: 'mdi:book-open', colour: '#a33d12', service: 'light.turn_on', confirm: 'yes',
  }] }), /true or false/);
  assert.throws(() => validateConfig({ ...base, moods: [{
    name: 'Reading', icon: 'mdi:book-open', colour: '#a33d12', service: 'light.turn_on', colour2: '#000000',
  }] }));
});

test('rejects a watch list with duplicates or invalid entities', () => {
  assert.throws(
    () => validateConfig({ ...base, watchList: ['sensor.example_battery', 'sensor.example_battery'] }),
    /unique/,
  );
  assert.throws(() => validateConfig({ ...base, watchList: ['Battery'] }), /entity IDs/);
  assert.throws(() => validateConfig({ ...base, watchList: 'sensor.example_battery' }), /list/);
});

test('rejects a presence mapping without a person entity and user', () => {
  assert.throws(() => validateConfig({ ...base, presence: { person: 'person.example_mike' } }), /`presence`/);
  assert.throws(() => validateConfig({
    ...base, presence: { person: 'light.example_lamp', user: 'Sample user' },
  }), /person\./);
  assert.throws(() => validateConfig({ ...base, presence: { person: 'person.example_mike', user: '' } }), /user/);
});

test('rejects a plan naming a room that does not exist and malformed shapes', () => {
  assert.throws(() => validateConfig({ ...base, plan: 'plan' }), /plan/);
  assert.throws(() => validateConfig({ ...base, plan: { garden: [] } }), /plan/);
  assert.throws(() => validateConfig({ ...base, plan: { rooms: {} } }), /plan\.rooms/);
  assert.throws(() => validateConfig({
    ...base,
    plan: { rooms: [{ room: 'other-room', points: [[0, 0], [10, 0], [10, 10]] }] },
  }), /configured room ID/);
  assert.throws(() => validateConfig({
    ...base,
    plan: { rooms: [{ room: 'sample-room', points: [[0, 0], [10, 0]] }] },
  }), /polygon/);
  assert.throws(() => validateConfig({
    ...base,
    plan: {
      rooms: [
        { room: 'sample-room', points: [[0, 0], [10, 0], [10, 10]] },
        { room: 'sample-room', points: [[0, 0], [5, 0], [5, 5]] },
      ],
    },
  }), /configured room ID/);
  assert.throws(() => validateConfig({
    ...base, plan: { walls: [{ points: [[0, 0], [10, 0], [10, 10]] }] },
  }), /two points/);
  assert.throws(() => validateConfig({
    ...base, plan: { devices: [{ entity: 'light.example_lamp', x: 120, y: 10 }] },
  }), /percentages/);
  assert.throws(() => validateConfig({ ...base, plan: { doors: [{ x: 10 }] } }), /door/);
  assert.throws(() => validateConfig({
    ...base, plan: { fixtures: [{ kind: '', x: 10, y: 10 }] },
  }), /fixture/);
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
