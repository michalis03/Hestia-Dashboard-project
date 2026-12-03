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
await import('../src/card.js?plan-behaviour');
console.info = originalInfo;

const rooms = [
  {
    id: 'living',
    label: 'Sample room',
    entities: ['light.example_lamp', 'sensor.example_temperature', 'binary_sensor.example_door'],
  },
  {
    id: 'second',
    label: 'Second room',
    entities: ['light.example_second', 'binary_sensor.example_motion'],
  },
];

const plan = {
  rooms: [
    { room: 'living', points: [[10, 10], [50, 10], [50, 50], [10, 50]] },
    { room: 'second', points: [[60, 10], [90, 10], [90, 50], [60, 50]] },
  ],
  walls: [{ points: [[10, 50], [50, 50]] }],
  doors: [{ x: 30, y: 10 }],
  fixtures: [{ kind: 'Sofa', x: 20, y: 30 }],
  devices: [
    { entity: 'light.example_lamp', x: 20, y: 25 },
    { entity: 'light.example_second', x: 75, y: 25 },
  ],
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
          supported_color_modes: ['brightness', 'color_temp'],
          brightness_pct: 50,
          color_temp: 250,
          min_mireds: 153,
          max_mireds: 500,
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

function markers(card) {
  return [...card.shadowRoot.querySelectorAll('circle.plan-device')];
}

function roomPolygons(card) {
  return [...card.shadowRoot.querySelectorAll('polygon.plan-room')];
}

function controls(card) {
  return card.shadowRoot.querySelector('.plan-controls');
}

// SVG elements have no `click()` helper in happy-dom, so dispatch the event.
function click(node) {
  node.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

test('draws rooms, walls, doors, fixtures and device markers from the plan', () => {
  const card = makeCard(makeHass([]));
  assert.ok(card.shadowRoot.querySelector('.plan-svg'), 'the plan SVG is rendered');
  const polygons = roomPolygons(card);
  assert.equal(polygons.length, 2);
  assert.equal(polygons[0].getAttribute('points'), '10,10 50,10 50,50 10,50');
  assert.equal(polygons[1].getAttribute('points'), '60,10 90,10 90,50 60,50');
  const labels = [...card.shadowRoot.querySelectorAll('.plan-room-label')].map((node) => node.textContent);
  assert.deepEqual(labels, ['Sample room', 'Second room']);
  assert.equal(card.shadowRoot.querySelectorAll('line.plan-wall').length, 1);
  assert.equal(card.shadowRoot.querySelectorAll('rect.plan-door').length, 1);
  assert.equal(card.shadowRoot.querySelectorAll('circle.plan-fixture').length, 1);
  const devices = markers(card);
  assert.equal(devices.length, 2);
  assert.equal(devices[0].getAttribute('cx'), '20');
  assert.equal(devices[0].getAttribute('cy'), '25');
  assert.equal(devices[1].getAttribute('cx'), '75');
  assert.equal(devices[1].getAttribute('cy'), '25');
});

test('shows temperature and humidity readouts only when the room has them', () => {
  const card = makeCard(makeHass([]));
  const temperatures = [...card.shadowRoot.querySelectorAll('.plan-room-temperature')];
  const humidities = [...card.shadowRoot.querySelectorAll('.plan-room-humidity')];
  assert.equal(temperatures[0].textContent, '21.5 °C');
  assert.equal(temperatures[0].classList.contains('is-empty'), false);
  assert.equal(temperatures[1].classList.contains('is-empty'), true);
  assert.ok(humidities.every((node) => node.classList.contains('is-empty')));
});

test('tapping a light marker calls homeassistant.toggle once', () => {
  const calls = [];
  const card = makeCard(makeHass(calls));
  click(markers(card)[0]);
  assert.deepEqual(calls, [['homeassistant', 'toggle', { entity_id: 'light.example_lamp' }]]);
});

test('a long press opens the light controls without toggling', async () => {
  const calls = [];
  const card = makeCard(makeHass(calls));
  const marker = markers(card)[0];
  marker.dispatchEvent(new window.Event('pointerdown'));
  await new Promise((resolve) => { setTimeout(resolve, 600); });
  marker.dispatchEvent(new window.Event('pointerup'));
  assert.equal(controls(card).hidden, false);
  assert.equal(controls(card).querySelector('.plan-controls-title').textContent, 'Controls for Example lamp');
  assert.equal(calls.length, 0);
});

test('a long press followed by a release does not also toggle', async () => {
  const calls = [];
  const card = makeCard(makeHass(calls));
  const marker = markers(card)[0];
  marker.dispatchEvent(new window.Event('pointerdown'));
  await new Promise((resolve) => { setTimeout(resolve, 600); });
  marker.dispatchEvent(new window.Event('pointerup'));
  click(marker);
  assert.equal(calls.length, 0);
  assert.equal(controls(card).hidden, false);
});

test('the quick controls call light.turn_on for brightness, colour temperature and colour', async () => {
  const calls = [];
  const card = makeCard(makeHass(calls));
  const marker = markers(card)[0];
  marker.dispatchEvent(new window.Event('pointerdown'));
  await new Promise((resolve) => { setTimeout(resolve, 600); });
  marker.dispatchEvent(new window.Event('pointerup'));

  const panel = controls(card);
  const brightness = panel.querySelector('.plan-brightness');
  assert.equal(brightness.value, '50');
  brightness.value = '70';
  brightness.dispatchEvent(new window.Event('change'));
  const colourTemperature = panel.querySelector('.plan-colour-temperature');
  assert.equal(colourTemperature.value, '250');
  colourTemperature.value = '300';
  colourTemperature.dispatchEvent(new window.Event('change'));

  assert.deepEqual(calls, [
    ['light', 'turn_on', { entity_id: 'light.example_lamp', brightness_pct: 70 }],
    ['light', 'turn_on', { entity_id: 'light.example_lamp', color_temp: 300 }],
  ]);
});

test('the light controls link to more-info and hide unsupported fields', async () => {
  const calls = [];
  const card = makeCard(makeHass(calls));
  const marker = markers(card)[0];
  marker.dispatchEvent(new window.Event('pointerdown'));
  await new Promise((resolve) => { setTimeout(resolve, 600); });
  marker.dispatchEvent(new window.Event('pointerup'));
  const panel = controls(card);
  assert.equal(panel.querySelector('.plan-colour').closest('label').hidden, true);
  const details = [];
  card.addEventListener('hass-more-info', (event) => details.push(event.detail));
  const moreInfo = [...panel.querySelectorAll('button')].find((node) => node.textContent === 'More info');
  moreInfo.click();
  assert.deepEqual(details, [{ entityId: 'light.example_lamp' }]);
});

test('tapping a room opens its panel and the close button dismisses it', () => {
  const card = makeCard(makeHass([]));
  const panel = card.shadowRoot.querySelector('.plan-room-panel');
  click(roomPolygons(card)[1]);
  assert.equal(panel.hidden, false);
  assert.equal(panel.querySelector('h2').textContent, 'Second room');
  [...panel.querySelectorAll('button')][0].click();
  assert.equal(panel.hidden, true);
});

test('markers follow a state change without being rebuilt', () => {
  const calls = [];
  const card = makeCard(makeHass(calls));
  const marker = markers(card)[0];
  assert.equal(marker.classList.contains('on'), false);
  const next = makeHass(calls);
  next.states['light.example_lamp'] = { ...next.states['light.example_lamp'], state: 'on' };
  card.hass = next;
  assert.equal(markers(card)[0], marker);
  assert.equal(marker.classList.contains('on'), true);
  assert.match(marker.getAttribute('aria-label'), /Example lamp: on/);
});

test('status chips hide when their data is absent and show when it is present', () => {
  const calls = [];
  const card = makeCard(makeHass(calls));
  const doors = card.shadowRoot.querySelector('.plan-chip-doors');
  const motion = card.shadowRoot.querySelector('.plan-chip-motion');
  const temperatures = [...card.shadowRoot.querySelectorAll('.plan-chip-temperature')];
  const lightsOff = card.shadowRoot.querySelector('.plan-chip-lights-off');
  assert.equal(doors.hidden, false);
  assert.equal(doors.textContent, 'Open doors or windows: 1');
  assert.equal(motion.hidden, true);
  assert.equal(temperatures.length, 2);
  assert.equal(temperatures[0].hidden, false);
  assert.equal(temperatures[0].textContent, 'Sample room: 21.5 °C');
  assert.equal(temperatures[1].hidden, true);
  assert.equal(lightsOff.hidden, false);
  assert.equal(lightsOff.textContent, 'All lights off');

  const next = makeHass(calls);
  next.states['binary_sensor.example_door'] = { ...next.states['binary_sensor.example_door'], state: 'off' };
  next.states['light.example_lamp'] = { ...next.states['light.example_lamp'], state: 'on' };
  card.hass = next;
  assert.equal(doors.hidden, true);
  assert.equal(lightsOff.hidden, true);

  const moving = makeHass(calls);
  moving.states['binary_sensor.example_motion'] = {
    ...moving.states['binary_sensor.example_motion'],
    state: 'on',
  };
  card.hass = moving;
  assert.equal(motion.hidden, false);
  assert.equal(motion.textContent, 'Motion: 1');
});

test('markers are focusable and Enter activates them', () => {
  const calls = [];
  const card = makeCard(makeHass(calls));
  const marker = markers(card)[0];
  assert.equal(marker.getAttribute('tabindex'), '0');
  assert.equal(marker.getAttribute('role'), 'button');
  marker.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.deepEqual(calls, [['homeassistant', 'toggle', { entity_id: 'light.example_lamp' }]]);
});

test('renders a generated plan when the configuration has none', () => {
  const card = document.createElement('hestia-community');
  card.setConfig({ type: 'custom:hestia-community', hestia: { version: 3, rooms } });
  card.hass = makeHass([]);
  document.body.append(card);
  assert.ok(card.shadowRoot.querySelector('.plan'), 'the default layout is drawn');
  assert.equal(card.shadowRoot.querySelectorAll('polygon.plan-room').length, rooms.length);
});
