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
await import('../src/card.js?card-behaviour');
console.info = originalInfo;

const lamp = { entity_id: 'light.example_lamp', state: 'on', attributes: { friendly_name: 'Example lamp' } };
const temperature = {
  entity_id: 'sensor.example_temperature',
  state: '21.5',
  attributes: { friendly_name: 'Example temperature' },
};
const wallSwitch = {
  entity_id: 'switch.example_switch',
  state: 'off',
  attributes: { friendly_name: 'Example switch' },
};
const fan = { entity_id: 'fan.example_fan', state: 'on', attributes: { friendly_name: 'Example fan' } };
const flag = { entity_id: 'input_boolean.example_flag', state: 'off', attributes: { friendly_name: 'Example flag' } };
const unavailableLamp = {
  entity_id: 'light.example_unavailable',
  state: 'unavailable',
  attributes: { friendly_name: 'Example unavailable lamp' },
};

const config = {
  type: 'custom:hestia-community',
  hestia: {
    version: 1,
    rooms: [
      {
        id: 'sample-room',
        label: 'Sample room',
        entities: ['light.example_lamp', 'sensor.example_temperature'],
      },
      { id: 'second-room', label: 'Second room', entities: ['binary_sensor.example_door'] },
      {
        id: 'toggle-room',
        label: 'Toggle room',
        entities: [
          'switch.example_switch',
          'fan.example_fan',
          'input_boolean.example_flag',
          'light.example_unavailable',
          'switch.example_missing',
        ],
      },
    ],
  },
};

function makeCard(hass) {
  const card = document.createElement('hestia-community');
  card.setConfig(config);
  card.hass = hass;
  document.body.append(card);
  return card;
}

function rows(card) {
  return [...card.shadowRoot.querySelectorAll('.row')];
}

function styleText(card) {
  return card.shadowRoot.querySelector('style').textContent;
}

function states() {
  return {
    'light.example_lamp': lamp,
    'sensor.example_temperature': temperature,
    'switch.example_switch': wallSwitch,
    'fan.example_fan': fan,
    'input_boolean.example_flag': flag,
    'light.example_unavailable': unavailableLamp,
  };
}

function collectMoreInfo(card) {
  const details = [];
  card.addEventListener('hass-more-info', (event) => details.push(event.detail));
  return details;
}

test('shows states formatted by hass.formatEntityState', () => {
  const hass = {
    states: states(),
    formatEntityState: (entity) => `${entity.state} formatted`,
  };
  const [lampRow, temperatureRow] = rows(makeCard(hass));
  assert.equal(lampRow.querySelector('.label').textContent, 'Example lamp');
  assert.equal(lampRow.querySelector('.state').textContent, 'on formatted');
  assert.equal(temperatureRow.querySelector('.state').textContent, '21.5 formatted');
});

test('falls back to the raw state when formatEntityState is unavailable', () => {
  const [lampRow, temperatureRow] = rows(makeCard({ states: states() }));
  assert.equal(lampRow.querySelector('.state').textContent, 'on');
  assert.equal(temperatureRow.querySelector('.state').textContent, '21.5');
});

test('shows ha-state-icon for present entities and hides it for missing ones', () => {
  const hass = { states: states(), formatEntityState: (entity) => entity.state };
  const [lampRow, , missingRow] = rows(makeCard(hass));
  const lampIcon = lampRow.querySelector('ha-state-icon');
  assert.ok(lampIcon);
  assert.equal(lampIcon.hass, hass);
  assert.equal(lampIcon.stateObj, lamp);
  assert.equal(lampIcon.hidden, false);
  assert.equal(missingRow.querySelector('.label').textContent, 'binary_sensor.example_door');
  assert.equal(missingRow.querySelector('.state').textContent, 'Missing entity');
  assert.equal(missingRow.querySelector('ha-state-icon').hidden, true);
});

test('fires hass-more-info for the row that is clicked', () => {
  const card = makeCard({ states: states(), formatEntityState: (entity) => entity.state });
  const details = collectMoreInfo(card);
  rows(card)[0].querySelector('.row-main').click();
  rows(card)[1].querySelector('.row-main').click();
  assert.deepEqual(details, [
    { entityId: 'light.example_lamp' },
    { entityId: 'sensor.example_temperature' },
  ]);
});

test('shows a clear empty state pointing to the editor when no rooms are configured', () => {
  for (const hestia of [undefined, { version: 1, rooms: [] }]) {
    const card = document.createElement('hestia-community');
    card.setConfig(hestia ? { type: 'custom:hestia-community', hestia } : { type: 'custom:hestia-community' });
    document.body.append(card);
    const empty = card.shadowRoot.querySelector('.empty');
    assert.ok(empty, 'empty state is rendered');
    assert.equal(empty.querySelector('h2').textContent, 'No rooms configured');
    assert.match(empty.textContent, /card editor/);
    assert.equal(card.shadowRoot.querySelector('.rooms'), null);
  }
});

test('uses Home Assistant theme variables and a one-column-to-grid layout', () => {
  const text = styleText(makeCard({ states: states() }));
  for (const variable of [
    '--primary-text-color',
    '--secondary-text-color',
    '--divider-color',
    '--primary-color',
    '--state-icon-color',
    '--secondary-background-color',
    '--ha-card-background',
    '--card-background-color',
    '--ha-card-border-radius',
  ]) {
    assert.ok(text.includes(`var(${variable}`), `${variable} is used`);
  }
  assert.match(text, /\.rooms \{ display: grid; grid-template-columns: 1fr;/);
  assert.match(text, /@media \(min-width: 600px\)/);
  assert.match(text, /repeat\(auto-fit, minmax\(220px, 1fr\)\)/);
});

test('truncates long names and exposes the full name as a tooltip', () => {
  const longName = 'A very long synthetic lamp name that does not fit on one row';
  const hass = {
    states: { 'light.example_lamp': { ...lamp, attributes: { friendly_name: longName } } },
    formatEntityState: () => 'on',
  };
  const card = makeCard(hass);
  const label = rows(card)[0].querySelector('.label');
  assert.equal(label.textContent, longName);
  assert.equal(label.title, longName);
  card.hass = {
    ...hass,
    states: { 'light.example_lamp': { ...lamp, attributes: { friendly_name: 'Short lamp' } } },
  };
  assert.equal(label.title, 'Short lamp');
  const text = styleText(card);
  assert.match(text, /white-space: nowrap/);
  assert.match(text, /text-overflow: ellipsis/);
});

test('opens more-info with Enter and Space and ignores other keys', () => {
  const card = makeCard({ states: states(), formatEntityState: (entity) => entity.state });
  const details = collectMoreInfo(card);
  const main = rows(card)[0].querySelector('.row-main');
  assert.equal(main.getAttribute('role'), 'button');
  assert.equal(main.getAttribute('tabindex'), '0');
  main.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  main.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  main.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
  assert.deepEqual(details, [
    { entityId: 'light.example_lamp' },
    { entityId: 'light.example_lamp' },
  ]);
});

test('adds a toggle only to light, switch, fan and input_boolean rows', () => {
  const card = makeCard({ states: states(), formatEntityState: (entity) => entity.state });
  const list = rows(card);
  assert.ok(list[0].querySelector('ha-switch'));
  assert.equal(list[1].querySelector('ha-switch'), null);
  assert.equal(list[2].querySelector('ha-switch'), null);
  for (const index of [3, 4, 5, 6, 7]) {
    assert.ok(list[index].querySelector('ha-switch'), `row ${index}`);
  }
});

test('the toggle reflects state changes without rebuilding the row', () => {
  const card = makeCard({ states: states(), formatEntityState: (entity) => entity.state });
  const row = rows(card)[0];
  const toggle = row.querySelector('ha-switch');
  assert.equal(toggle.checked, true);
  const next = states();
  next['light.example_lamp'] = { ...lamp, state: 'off' };
  card.hass = { states: next, formatEntityState: (entity) => entity.state };
  assert.equal(rows(card)[0], row);
  assert.equal(toggle.checked, false);
});

test('the toggle is disabled for unavailable entities and hidden for missing ones', () => {
  const card = makeCard({ states: states(), formatEntityState: (entity) => entity.state });
  assert.equal(rows(card)[6].querySelector('ha-switch').disabled, true);
  assert.equal(rows(card)[7].querySelector('ha-switch').hidden, true);
});

test('the toggle has an accessible label', () => {
  const card = makeCard({ states: states(), formatEntityState: (entity) => entity.state });
  assert.equal(rows(card)[0].querySelector('ha-switch').getAttribute('aria-label'), 'Toggle Example lamp');
  assert.equal(rows(card)[3].querySelector('ha-switch').getAttribute('aria-label'), 'Toggle Example switch');
});

test('activating the toggle calls homeassistant.toggle without opening more-info', () => {
  const calls = [];
  const hass = {
    states: states(),
    formatEntityState: (entity) => entity.state,
    callService: (...args) => calls.push(args),
  };
  const card = makeCard(hass);
  const details = collectMoreInfo(card);
  const toggle = rows(card)[0].querySelector('ha-switch');
  toggle.click();
  toggle.dispatchEvent(new Event('change'));
  assert.deepEqual(calls, [['homeassistant', 'toggle', { entity_id: 'light.example_lamp' }]]);
  assert.deepEqual(details, []);
});
