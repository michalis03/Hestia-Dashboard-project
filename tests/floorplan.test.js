import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Window } from 'happy-dom';

const window = new Window();
globalThis.window = window;
globalThis.document = window.document;
globalThis.HTMLElement = window.HTMLElement;
globalThis.customElements = window.customElements;
globalThis.CustomEvent = window.CustomEvent;
globalThis.Event = window.Event;

const originalInfo = console.info;
console.info = () => {};
await import('../src/card.js?floorplan-behaviour');
console.info = originalInfo;

const lamp = { entity_id: 'light.example_lamp', state: 'on', attributes: { friendly_name: 'Example lamp' } };
const door = {
  entity_id: 'binary_sensor.example_door',
  state: 'off',
  attributes: { friendly_name: 'Example door' },
};
const hallwaySwitch = {
  entity_id: 'switch.example_hall',
  state: 'off',
  attributes: { friendly_name: 'Example hallway switch' },
};

const rooms = [
  {
    id: 'sample-room',
    label: 'Sample room',
    entities: ['light.example_lamp', 'binary_sensor.example_door'],
  },
  { id: 'hall', label: 'Hall', entities: ['switch.example_hall'] },
];

const floorplan = {
  image: '/local/floorplan.png',
  rooms: {
    'sample-room': { x: 10, y: 20, width: 30, height: 25 },
    hall: { x: 50, y: 20, width: 20, height: 15 },
  },
};

const base = { type: 'custom:hestia-community', hestia: { version: 2, rooms } };

function states() {
  return {
    'light.example_lamp': lamp,
    'binary_sensor.example_door': door,
    'switch.example_hall': hallwaySwitch,
  };
}

function makeCard(config, hass = { states: states() }) {
  const card = document.createElement('hestia-community');
  card.setConfig(config);
  card.hass = hass;
  document.body.append(card);
  return card;
}

test('is off unless a floor plan is configured', () => {
  const card = makeCard(base);
  assert.equal(card.shadowRoot.querySelector('.floorplan'), null);
});

test('renders the plan image and room areas at their saved positions', () => {
  const card = makeCard({ ...base, floorplan });
  const section = card.shadowRoot.querySelector('.floorplan');
  assert.ok(section, 'floor plan is rendered');
  assert.equal(section.querySelector('h2').textContent, 'Floor plan');
  assert.equal(section.querySelector('img').getAttribute('src'), '/local/floorplan.png');
  assert.equal(section.querySelector('img').getAttribute('alt'), '');

  const areas = [...section.querySelectorAll('.floorplan-room')];
  assert.equal(areas.length, 2);
  assert.deepEqual(areas.map((area) => area.textContent), ['Sample room', 'Hall']);
  assert.equal(areas[0].style.left, '10%');
  assert.equal(areas[0].style.top, '20%');
  assert.equal(areas[0].style.width, '30%');
  assert.equal(areas[0].style.height, '25%');
  assert.equal(areas[1].style.left, '50%');
});

test('matches the coordinate box to a non-3:2 image', () => {
  const card = makeCard({ ...base, floorplan });
  const canvas = card.shadowRoot.querySelector('.floorplan-canvas');
  const image = canvas.querySelector('img');
  assert.match(card.shadowRoot.querySelector('style').textContent, /aspect-ratio: 3 \/ 2/);
  assert.equal(canvas.style.aspectRatio, '');

  Object.defineProperty(image, 'naturalWidth', { value: 1600 });
  Object.defineProperty(image, 'naturalHeight', { value: 900 });
  image.dispatchEvent(new window.Event('load'));

  assert.equal(canvas.style.aspectRatio, '1600 / 900');
  assert.equal(canvas.querySelectorAll('.floorplan-room').length, 2);
});

test('renders a layout without an image', () => {
  const card = makeCard({ ...base, floorplan: { rooms: floorplan.rooms } });
  const section = card.shadowRoot.querySelector('.floorplan');
  assert.ok(section);
  assert.equal(section.querySelector('img'), null);
  assert.equal(section.querySelectorAll('.floorplan-room').length, 2);
});

test('lights up rooms whose lights are on and follows state changes', () => {
  const card = makeCard({ ...base, floorplan });
  const areas = [...card.shadowRoot.querySelectorAll('.floorplan-room')];
  assert.equal(areas[0].classList.contains('lit'), true);
  assert.equal(areas[0].getAttribute('aria-label'), 'Sample room, lights on');
  assert.equal(areas[1].classList.contains('lit'), false);
  assert.equal(areas[1].getAttribute('aria-label'), 'Hall, lights off');

  card.hass = {
    states: { ...states(), 'light.example_lamp': { ...lamp, state: 'off' } },
  };
  assert.equal(areas[0].classList.contains('lit'), false);
  assert.equal(areas[0].getAttribute('aria-label'), 'Sample room, lights off');

  card.hass = {
    states: { ...states(), 'light.example_lamp': { ...lamp, state: 'on' } },
  };
  assert.equal(areas[0].classList.contains('lit'), true);
});

test('opens more info for the first light in a room', () => {
  const card = makeCard({ ...base, floorplan });
  const opened = [];
  card.addEventListener('hass-more-info', (event) => opened.push(event.detail.entityId));
  const areas = [...card.shadowRoot.querySelectorAll('.floorplan-room')];
  areas[0].click();
  areas[1].click();
  assert.deepEqual(opened, ['light.example_lamp', 'switch.example_hall']);
});

test('localizes the plan title and room labels', () => {
  const card = makeCard(
    { ...base, floorplan },
    { states: states(), locale: { language: 'el' } },
  );
  const section = card.shadowRoot.querySelector('.floorplan');
  assert.equal(section.querySelector('h2').textContent, 'Κάτοψη');
  assert.equal(
    section.querySelectorAll('.floorplan-room')[0].getAttribute('aria-label'),
    'Sample room, φώτα αναμμένα',
  );
});

test('rejects an area that does not match a configured room', () => {
  assert.throws(() => makeCard({
    ...base,
    floorplan: { rooms: { kitchen: { x: 0, y: 0, width: 10, height: 10 } } },
  }));
});
