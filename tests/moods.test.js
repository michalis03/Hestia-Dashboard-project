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
await import('../src/card.js?moods');
console.info = originalInfo;

const rooms = [{
  id: 'sample-room',
  label: 'Sample room',
  entities: ['light.example_lamp'],
}];

const moods = [
  {
    name: 'Reading light',
    icon: 'mdi:book-open-page-variant',
    colour: '#a33d12',
    service: 'light.turn_on',
  },
  {
    name: 'Good night',
    icon: 'mdi:weather-night',
    colour: '#2b4a6f',
    script: 'script.example_good_night',
  },
  {
    name: 'Away',
    icon: 'mdi:home-export-outline',
    colour: '#4c8bf5',
    service: 'scene.turn_on',
    confirm: true,
  },
];

const config = (moodList = moods) => ({
  type: 'custom:hestia-community',
  hestia: { version: 3, rooms, moods: moodList },
});

function makeHass(calls) {
  return {
    locale: { language: 'en' },
    states: {
      'light.example_lamp': {
        entity_id: 'light.example_lamp',
        state: 'off',
        attributes: { friendly_name: 'Example lamp' },
      },
      'script.example_good_night': {
        entity_id: 'script.example_good_night',
        state: 'off',
        attributes: { friendly_name: 'Good night' },
      },
    },
    callService: (...args) => calls.push(args),
  };
}

function makeCard(calls, moodList) {
  const card = document.createElement('hestia-community');
  card.setConfig(config(moodList));
  card.hass = makeHass(calls);
  document.body.append(card);
  return card;
}

function buttons(card) {
  return [...card.shadowRoot.querySelectorAll('.home-mood')];
}

function click(node) {
  node.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
}

test('moods render from configuration in configuration order', () => {
  const card = makeCard([]);
  assert.deepEqual(buttons(card).map((button) => button.textContent), [
    'Reading light', 'Good night', 'Away',
  ]);
  assert.equal(card.shadowRoot.querySelector('.home-moods h2').textContent, 'Moods');
});

test('a service mood calls that service', () => {
  const calls = [];
  const card = makeCard(calls);
  click(buttons(card)[0]);
  assert.deepEqual(calls, [['light', 'turn_on', {}]]);
});

test('a script mood calls script.turn_on with its entity', () => {
  const calls = [];
  const card = makeCard(calls);
  click(buttons(card)[1]);
  assert.deepEqual(calls, [['script', 'turn_on', { entity_id: 'script.example_good_night' }]]);
});

test('a confirmation blocks the call until it is accepted', () => {
  const calls = [];
  const card = makeCard(calls);
  const answers = [false, true];
  const original = globalThis.confirm;
  globalThis.confirm = () => answers.shift();

  click(buttons(card)[2]);
  assert.deepEqual(calls, []);
  click(buttons(card)[2]);
  assert.deepEqual(calls, [['scene', 'turn_on', {}]]);

  globalThis.confirm = original;
});

test('a missing script entity disables its mood', () => {
  const calls = [];
  const card = makeCard(calls);
  const next = makeHass(calls);
  delete next.states['script.example_good_night'];
  card.hass = next;

  const button = buttons(card)[1];
  assert.equal(button.disabled, true);
  click(button);
  assert.deepEqual(calls, []);
});

test('a service the server no longer offers disables its mood', () => {
  const calls = [];
  const card = makeCard(calls);
  const next = makeHass(calls);
  next.services = { script: { turn_on: {} } };
  card.hass = next;

  const [button] = buttons(card);
  assert.equal(button.disabled, true);
  assert.equal(button.title, 'Missing entity');
  click(button);
  assert.deepEqual(calls, []);

  next.services = { light: { turn_on: {} } };
  card.hass = next;
  assert.equal(button.disabled, false);
  assert.equal(button.hasAttribute('title'), false);
});

test('a configuration without moods renders nothing', () => {
  const card = makeCard([], []);
  assert.equal(card.shadowRoot.querySelector('.home-moods').hidden, true);
  assert.equal(buttons(card).length, 0);
});
