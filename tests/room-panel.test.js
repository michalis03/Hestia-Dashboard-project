import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Window } from 'happy-dom';

const window = new Window();
globalThis.window = window;
globalThis.document = window.document;
globalThis.HTMLElement = window.HTMLElement;
globalThis.customElements = window.customElements;
globalThis.CustomEvent = window.CustomEvent;
globalThis.KeyboardEvent = window.KeyboardEvent;
globalThis.Event = window.Event;

const originalInfo = console.info;
console.info = () => {};
await import('../src/card.js?room-panel');
console.info = originalInfo;

const rooms = [
  {
    id: 'living',
    label: 'Sample room',
    entities: [
      'light.example_lamp',
      'sensor.example_temperature',
      'sensor.example_humidity',
      'binary_sensor.example_door',
      'binary_sensor.example_motion',
      'climate.example_thermostat',
    ],
  },
  {
    id: 'second',
    label: 'Second room',
    entities: ['light.example_second', 'sensor.example_second_temperature'],
  },
  { id: 'empty', label: 'Empty room', entities: [] },
];

const plan = {
  rooms: [
    { room: 'living', points: [[10, 10], [50, 10], [50, 50], [10, 50]] },
    { room: 'second', points: [[60, 10], [90, 10], [90, 50], [60, 50]] },
    { room: 'empty', points: [[10, 60], [40, 60], [40, 90], [10, 90]] },
  ],
  walls: [],
  devices: [],
  doors: [],
  fixtures: [],
};

const config = { type: 'custom:hestia-community', hestia: { version: 3, rooms, plan } };

function makeHass(calls, overrides = {}) {
  return {
    states: {
      'light.example_lamp': {
        entity_id: 'light.example_lamp',
        state: 'off',
        attributes: {
          friendly_name: 'Example lamp',
          supported_color_modes: ['brightness', 'color_temp', 'hs'],
          brightness_pct: 50,
          color_temp: 250,
          min_mireds: 153,
          max_mireds: 500,
          rgb_color: [255, 255, 255],
        },
      },
      'light.example_second': {
        entity_id: 'light.example_second',
        state: 'off',
        attributes: { friendly_name: 'Second lamp', supported_color_modes: ['onoff'] },
      },
      'sensor.example_temperature': {
        entity_id: 'sensor.example_temperature',
        state: '21.5',
        attributes: { friendly_name: 'Example temperature', device_class: 'temperature', unit_of_measurement: '°C' },
      },
      'sensor.example_humidity': {
        entity_id: 'sensor.example_humidity',
        state: '45',
        attributes: { friendly_name: 'Example humidity', device_class: 'humidity', unit_of_measurement: '%' },
      },
      'sensor.example_second_temperature': {
        entity_id: 'sensor.example_second_temperature',
        state: '19',
        attributes: { friendly_name: 'Second temperature', device_class: 'temperature', unit_of_measurement: '°C' },
      },
      'binary_sensor.example_door': {
        entity_id: 'binary_sensor.example_door',
        state: 'on',
        attributes: { friendly_name: 'Example door', device_class: 'door' },
      },
      'binary_sensor.example_motion': {
        entity_id: 'binary_sensor.example_motion',
        state: 'off',
        attributes: { friendly_name: 'Example motion', device_class: 'motion' },
      },
      'climate.example_thermostat': {
        entity_id: 'climate.example_thermostat',
        state: 'heat',
        attributes: {
          friendly_name: 'Example thermostat',
          temperature: 21,
          current_temperature: 20,
          min_temp: 10,
          max_temp: 30,
          target_temp_step: 0.5,
        },
      },
    },
    locale: { language: 'en' },
    formatEntityState: (entity) => (entity.attributes.unit_of_measurement
      ? `${entity.state} ${entity.attributes.unit_of_measurement}`
      : entity.state),
    callService: (...args) => calls.push(args),
    ...overrides,
  };
}

function makeCard(hass) {
  const card = document.createElement('hestia-community');
  card.setConfig(config);
  card.hass = hass;
  document.body.append(card);
  return card;
}

function click(node) {
  node.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

function polygons(card) {
  return [...card.shadowRoot.querySelectorAll('polygon.plan-room')];
}

function panel(card) {
  return card.shadowRoot.querySelector('.plan-room-panel');
}

test('a plan room opens the panel for exactly that room', () => {
  const calls = [];
  const card = makeCard(makeHass(calls));

  click(polygons(card)[1]);
  const roomPanel = panel(card);
  assert.equal(roomPanel.hidden, false);
  assert.equal(roomPanel.querySelector('h2').textContent, 'Second room');
  assert.deepEqual(
    [...roomPanel.querySelectorAll('.plan-room-device')].map((row) => row.dataset.entity),
    ['light.example_second'],
  );
  assert.match(roomPanel.textContent, /Second lamp/);
  assert.match(roomPanel.textContent, /19 °C/);
  assert.doesNotMatch(roomPanel.textContent, /Example lamp/);
  assert.doesNotMatch(roomPanel.textContent, /Example thermostat/);
});

test('the room list opens the same panel for its room', () => {
  const calls = [];
  const card = makeCard(makeHass(calls));
  const open = [...card.shadowRoot.querySelectorAll('button.room-open')]
    .find((button) => button.getAttribute('aria-label') === 'Open Second room');

  assert.ok(open, 'the room list has an open control');
  click(open);

  const roomPanel = panel(card);
  assert.equal(roomPanel.hidden, false);
  assert.equal(roomPanel.querySelector('h2').textContent, 'Second room');
  assert.deepEqual(
    [...roomPanel.querySelectorAll('.plan-room-device')].map((row) => row.dataset.entity),
    ['light.example_second'],
  );
});

test('light controls call the matching services with the chosen values', () => {
  const calls = [];
  const card = makeCard(makeHass(calls));
  click(polygons(card)[0]);
  const row = panel(card).querySelector('[data-entity="light.example_lamp"]');

  click(row.querySelector('button'));
  assert.deepEqual(calls.at(-1), ['homeassistant', 'toggle', { entity_id: 'light.example_lamp' }]);

  const [brightness, colourTemperature] = row.querySelectorAll('input[type="range"]');
  brightness.value = '35';
  brightness.dispatchEvent(new window.Event('change'));
  assert.deepEqual(calls.at(-1), [
    'light', 'turn_on', { entity_id: 'light.example_lamp', brightness_pct: 35 },
  ]);

  colourTemperature.value = '300';
  colourTemperature.dispatchEvent(new window.Event('change'));
  assert.deepEqual(calls.at(-1), [
    'light', 'turn_on', { entity_id: 'light.example_lamp', color_temp: 300 },
  ]);

  const colour = row.querySelector('input[type="color"]');
  colour.value = '#ff0000';
  colour.dispatchEvent(new window.Event('change'));
  assert.deepEqual(calls.at(-1), [
    'light', 'turn_on', { entity_id: 'light.example_lamp', rgb_color: [255, 0, 0] },
  ]);
});

test('climate controls respect the target step and the temperature limits', () => {
  const calls = [];
  const card = makeCard(makeHass(calls));
  click(polygons(card)[0]);
  const climate = panel(card).querySelector('.plan-climate');
  const [decrease, increase] = climate.querySelectorAll('button');
  assert.equal(climate.querySelector('.plan-climate-target').textContent, '21');

  click(increase);
  assert.deepEqual(calls.at(-1), [
    'climate', 'set_temperature', { entity_id: 'climate.example_thermostat', temperature: 21.5 },
  ]);

  const above = makeHass(calls);
  above.states['climate.example_thermostat'].attributes.temperature = 29.8;
  card.hass = above;
  click(increase);
  assert.deepEqual(calls.at(-1), [
    'climate', 'set_temperature', { entity_id: 'climate.example_thermostat', temperature: 30 },
  ]);

  const below = makeHass(calls);
  below.states['climate.example_thermostat'].attributes.temperature = 10.2;
  card.hass = below;
  click(decrease);
  assert.deepEqual(calls.at(-1), [
    'climate', 'set_temperature', { entity_id: 'climate.example_thermostat', temperature: 10 },
  ]);
});

test('Escape closes the panel and returns focus to its opener', () => {
  const calls = [];
  const card = makeCard(makeHass(calls));
  const polygon = polygons(card)[0];
  polygon.focus();
  click(polygon);
  const roomPanel = panel(card);
  assert.equal(roomPanel.hidden, false);
  assert.ok(roomPanel.contains(card.shadowRoot.activeElement), 'focus moves into the panel');

  roomPanel.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(roomPanel.hidden, true);
  assert.equal(card.shadowRoot.activeElement, polygon);
});

test('an entity disappearing mid-session leaves the panel usable', () => {
  const calls = [];
  const card = makeCard(makeHass(calls));
  click(polygons(card)[0]);
  const roomPanel = panel(card);
  const row = roomPanel.querySelector('[data-entity="light.example_lamp"]');

  const next = makeHass(calls);
  delete next.states['light.example_lamp'];
  card.hass = next;

  assert.equal(roomPanel.hidden, false);
  assert.equal(row.querySelector('.plan-room-device-state').textContent, 'Missing entity');
  assert.equal(row.querySelector('button').disabled, true);
  assert.match(roomPanel.textContent, /21.5 °C/);
});

test('an empty room shows the empty state', () => {
  const calls = [];
  const card = makeCard(makeHass(calls));
  click(polygons(card)[2]);
  const roomPanel = panel(card);
  assert.equal(roomPanel.querySelector('h2').textContent, 'Empty room');
  assert.equal(roomPanel.querySelector('.plan-room-empty').textContent, 'This room has no devices.');
  assert.equal(roomPanel.querySelectorAll('.plan-room-device').length, 0);
});
