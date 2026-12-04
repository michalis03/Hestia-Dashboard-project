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
await import('../src/card.js?timeline-behaviour');
console.info = originalInfo;

const lamp = { entity_id: 'light.example_lamp', state: 'on', attributes: { friendly_name: 'Example lamp' } };
const door = {
  entity_id: 'binary_sensor.example_door',
  state: 'off',
  attributes: { friendly_name: 'Example door' },
};

const config = {
  type: 'custom:hestia-community',
  hestia: {
    version: 1,
    rooms: [{ id: 'sample-room', label: 'Sample room', entities: ['light.example_lamp', 'binary_sensor.example_door'] }],
  },
};

function states() {
  return {
    'light.example_lamp': lamp,
    'binary_sensor.example_door': door,
  };
}

function events() {
  return [
    { when: '2026-12-02T06:15:00Z', entity_id: 'light.example_lamp', state: 'on' },
    { when: '2026-12-02T07:40:00Z', entity_id: 'binary_sensor.example_door', state: 'on' },
    { when: '2026-12-02T08:05:00Z', entity_id: 'light.example_lamp', state: 'off' },
  ];
}

function makeCard(timeline, hass) {
  const card = document.createElement('hestia-community');
  card.setConfig({ ...config, timeline });
  card.hass = hass;
  document.body.append(card);
  return card;
}

function flush() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

test('is off by default and makes no websocket call', () => {
  const calls = [];
  const card = makeCard(undefined, { states: states(), callWS: (...args) => calls.push(args) });
  assert.equal(card.shadowRoot.querySelector('.timeline'), null);
  assert.equal(calls.length, 0);
  assert.ok(card.shadowRoot.querySelector('#hestia-panel-home .placeholder'));
});

test('mounts the timeline in the Home tab instead of the House tab', async () => {
  const card = makeCard(true, { states: states(), callWS: () => Promise.resolve(events()) });
  await flush();
  const home = card.shadowRoot.querySelector('#hestia-panel-home');
  const house = card.shadowRoot.querySelector('#hestia-panel-house');
  assert.ok(home.querySelector('.timeline'), 'the timeline is in the Home tab');
  assert.equal(house.querySelector('.timeline'), null, 'the House tab has no timeline');
  assert.equal(home.querySelector('.placeholder'), null, 'the Home placeholder is replaced');
});

test('loads today\'s logbook events for the configured entities', async () => {
  const calls = [];
  const card = makeCard(true, {
    states: states(),
    callWS: (...args) => {
      calls.push(args);
      return Promise.resolve(events());
    },
  });
  await flush();

  assert.equal(calls.length, 1);
  const request = calls[0][0];
  assert.equal(request.type, 'logbook/get_events');
  assert.deepEqual(request.entity_ids, ['light.example_lamp', 'binary_sensor.example_door']);
  assert.equal(new Date(request.start_time).getHours(), 0);
  assert.ok(new Date(request.end_time) > new Date(request.start_time));

  const section = card.shadowRoot.querySelector('.timeline');
  assert.ok(section, 'timeline is rendered');
  assert.equal(section.querySelector('h2').textContent, 'Today');
  assert.equal(section.querySelectorAll('.timeline-marker').length, 3);
  const items = [...section.querySelectorAll('.timeline-events li')].map((item) => item.textContent);
  assert.equal(items.length, 3);
  assert.match(items[0], /Example lamp · on$/);
  assert.match(items[1], /Example door · on$/);
  assert.match(items[2], /Example lamp · off$/);
  const positions = [...section.querySelectorAll('.timeline-marker')].map((marker) => marker.style.left);
  assert.ok(positions.every((position) => position.endsWith('%')));
});

test('converts Unix-second logbook times, sorts them and positions the markers', async () => {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const elapsed = Date.now() - start.getTime();
  const at = (fraction) => new Date(start.getTime() + Math.round(elapsed * fraction));
  const early = at(0.3);
  const middle = at(0.6);
  const late = at(0.9);
  const before = Date.now();
  const card = makeCard(true, {
    states: states(),
    callWS: () => Promise.resolve([
      { when: middle.getTime() / 1000, entity_id: 'binary_sensor.example_door', state: 'on' },
      { when: 'not-a-date', entity_id: 'light.example_lamp', state: 'on' },
      { when: early.getTime() / 1000, entity_id: 'light.example_lamp', state: 'on' },
      { when: late.toISOString(), entity_id: 'light.example_lamp', state: 'off' },
    ]),
  });
  const after = Date.now();
  await flush();

  const section = card.shadowRoot.querySelector('.timeline');
  const markers = [...section.querySelectorAll('.timeline-marker')];
  assert.equal(markers.length, 3, 'the event with an invalid date is dropped');
  const time = (date) => date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const items = [...section.querySelectorAll('.timeline-events li')].map((item) => item.textContent);
  assert.deepEqual(items, [
    `${time(early)} · Example lamp · on`,
    `${time(middle)} · Example door · on`,
    `${time(late)} · Example lamp · off`,
  ]);
  assert.deepEqual(markers.map((marker) => marker.title), items);

  const position = (date, now) => ((date.getTime() - start.getTime()) / (now - start.getTime())) * 100;
  const positions = markers.map((marker) => Number.parseFloat(marker.style.left));
  [early, middle, late].forEach((date, index) => {
    assert.ok(positions[index] > position(date, before) - 0.01, `marker ${index} is not too far left`);
    assert.ok(positions[index] < position(date, after) + 0.01, `marker ${index} is not too far right`);
  });
  assert.ok(positions.every((value) => value > 0), 'no marker is pinned to January 1970');
  assert.ok(positions[0] < positions[1] && positions[1] < positions[2]);
});

test('asks for the logbook only once while hass keeps updating', async () => {
  const calls = [];
  const hass = {
    states: states(),
    callWS: (...args) => {
      calls.push(args);
      return Promise.resolve(events());
    },
  };
  const card = makeCard(true, hass);
  await flush();
  card.hass = { ...hass, states: { ...states() } };
  await flush();
  assert.equal(calls.length, 1);
});

test('ignores a response from a render that has been replaced', async () => {
  const resolvers = [];
  const calls = [];
  const hass = {
    states: states(),
    callWS: (...args) => {
      calls.push(args);
      return new Promise((resolve) => resolvers.push(resolve));
    },
  };
  const card = makeCard(true, hass);
  card.setConfig({ ...config, timeline: true });
  assert.equal(calls.length, 2);

  resolvers[0](events());
  await flush();
  assert.equal(card.shadowRoot.querySelectorAll('.timeline-marker').length, 0);

  resolvers[1](events());
  await flush();
  assert.equal(card.shadowRoot.querySelectorAll('.timeline-marker').length, 3);
});

test('shows an empty message when there are no events today', async () => {
  const card = makeCard(true, { states: states(), callWS: () => Promise.resolve([]) });
  await flush();
  assert.equal(card.shadowRoot.querySelectorAll('.timeline-marker').length, 0);
  assert.equal(card.shadowRoot.querySelector('.timeline-empty').textContent, 'No events today.');
});

test('keeps the tab usable when the websocket call fails', async () => {
  const card = makeCard(true, {
    states: states(),
    callWS: () => Promise.reject(new Error('not supported')),
  });
  await flush();
  const home = card.shadowRoot.querySelector('#hestia-panel-home');
  const section = home.querySelector('.timeline');
  assert.ok(section, 'the Home tab is still rendered');
  assert.equal(section.querySelectorAll('.timeline-marker').length, 0);
  assert.equal(section.querySelector('.timeline-empty').textContent, '');
});

test('localizes the timeline title and empty message', async () => {
  const card = makeCard(true, {
    states: states(),
    locale: { language: 'el' },
    callWS: () => Promise.resolve([]),
  });
  await flush();
  const section = card.shadowRoot.querySelector('.timeline');
  assert.equal(section.querySelector('h2').textContent, 'Σήμερα');
  assert.equal(section.querySelector('.timeline-empty').textContent, 'Δεν υπάρχουν συμβάντα σήμερα.');
});

test('skips the module when the card has no configuration', () => {
  const card = document.createElement('hestia-community');
  card.setConfig({ type: 'custom:hestia-community', timeline: true });
  card.hass = { states: {}, user: { is_admin: true }, callWS: () => Promise.resolve([]) };
  document.body.append(card);
  assert.equal(card.shadowRoot.querySelector('.timeline'), null);
});
