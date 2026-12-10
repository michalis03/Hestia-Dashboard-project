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

const ceiling = { entity_id: 'light.example_ceiling', state: 'off', attributes: { friendly_name: 'Example ceiling' } };
const humidity = {
  entity_id: 'sensor.example_humidity',
  state: '40',
  attributes: { friendly_name: 'Example humidity', device_class: 'humidity', unit_of_measurement: '%' },
};
const summaryTemperature = {
  entity_id: 'sensor.example_temperature',
  state: '21.5',
  attributes: { friendly_name: 'Example temperature', device_class: 'temperature', unit_of_measurement: '°C' },
};
const door = {
  entity_id: 'binary_sensor.example_door',
  state: 'on',
  attributes: { friendly_name: 'Example door', device_class: 'door' },
};
const windowSensor = {
  entity_id: 'binary_sensor.example_window',
  state: 'off',
  attributes: { friendly_name: 'Example window', device_class: 'window' },
};
const garage = {
  entity_id: 'binary_sensor.example_garage',
  state: 'off',
  attributes: { friendly_name: 'Example garage', device_class: 'garage_door' },
};

const summaryConfig = {
  type: 'custom:hestia-community',
  hestia: {
    version: 1,
    rooms: [
      {
        id: 'summary-room',
        label: 'Summary room',
        entities: [
          'light.example_lamp',
          'light.example_ceiling',
          'sensor.example_temperature',
          'sensor.example_humidity',
          'binary_sensor.example_door',
          'binary_sensor.example_window',
        ],
      },
      { id: 'quiet-room', label: 'Quiet room', entities: ['binary_sensor.example_garage'] },
    ],
  },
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

function summaryStates() {
  return {
    'light.example_lamp': lamp,
    'light.example_ceiling': ceiling,
    'sensor.example_temperature': summaryTemperature,
    'sensor.example_humidity': humidity,
    'binary_sensor.example_door': door,
    'binary_sensor.example_window': windowSensor,
    'binary_sensor.example_garage': garage,
  };
}

function makeSummaryCard(states, locale) {
  const card = document.createElement('hestia-community');
  card.setConfig(summaryConfig);
  card.hass = {
    states,
    locale,
    formatEntityState: (entity) => (entity.attributes.unit_of_measurement
      ? `${entity.state} ${entity.attributes.unit_of_measurement}`
      : entity.state),
  };
  document.body.append(card);
  return card;
}

function roomChips(card, index = 0) {
  return [...card.shadowRoot.querySelectorAll('.rooms > section')[index].querySelectorAll('.chip')];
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

test('renders a diagnostic entity that the configuration lists explicitly', () => {
  const card = document.createElement('hestia-community');
  card.setConfig({
    type: 'custom:hestia-community',
    hestia: {
      version: 1,
      rooms: [{ id: 'sample-room', label: 'Sample room', entities: ['sensor.example_temperature'] }],
    },
  });
  card.hass = {
    states: { 'sensor.example_temperature': temperature },
    entities: { 'sensor.example_temperature': { entity_category: 'diagnostic' } },
  };
  document.body.append(card);
  const [row] = rows(card);
  assert.equal(row.querySelector('.label').textContent, 'Example temperature');
  assert.equal(row.querySelector('.state').textContent, '21.5');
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
  const card = document.createElement('hestia-community');
  card.setConfig({ type: 'custom:hestia-community', hestia: { version: 1, rooms: [] } });
  card.hass = { states: {}, user: { is_admin: true } };
  document.body.append(card);
  const empty = card.shadowRoot.querySelector('.empty');
  assert.ok(empty, 'empty state is rendered');
  assert.equal(empty.querySelector('h2').textContent, 'No rooms configured');
  assert.match(empty.textContent, /card editor/);
  assert.equal(card.shadowRoot.querySelector('.rooms'), null);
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

test('shows summary chips for lights, temperature, humidity and open doors or windows', () => {
  const card = makeSummaryCard(summaryStates());
  const [lights, temperatureChip, humidityChip, openings] = roomChips(card);
  assert.equal(lights.hidden, false);
  assert.equal(lights.textContent, 'Lights on: 1');
  assert.equal(lights.querySelector('ha-icon').getAttribute('icon'), 'mdi:lightbulb-group-outline');
  assert.equal(temperatureChip.hidden, false);
  assert.equal(temperatureChip.textContent, '21.5 °C');
  assert.equal(humidityChip.hidden, false);
  assert.equal(humidityChip.textContent, '40 %');
  assert.equal(openings.hidden, false);
  assert.equal(openings.textContent, 'Open doors or windows: 1');
});

test('hides summary chips that the room has no data for', () => {
  const card = makeSummaryCard(summaryStates());
  assert.ok(roomChips(card, 1).every((chip) => chip.hidden));
});

test('updates summary chips in place and localizes them', () => {
  const states = summaryStates();
  const card = makeSummaryCard(states, { language: 'el' });
  const [lights, temperatureChip, , openings] = roomChips(card);
  const row = rows(card)[0];
  assert.equal(lights.textContent, 'Φώτα αναμμένα: 1');

  card.hass = {
    states: {
      ...states,
      'light.example_lamp': { ...lamp, state: 'off' },
      'sensor.example_temperature': { ...summaryTemperature, state: '22' },
      'binary_sensor.example_door': { ...door, state: 'off' },
      'binary_sensor.example_window': { ...windowSensor, state: 'on' },
    },
    locale: { language: 'el' },
    formatEntityState: (entity) => (entity.attributes.unit_of_measurement
      ? `${entity.state} ${entity.attributes.unit_of_measurement}`
      : entity.state),
  };

  const updated = roomChips(card);
  assert.equal(updated[0], lights);
  assert.equal(updated[1], temperatureChip);
  assert.equal(updated[3], openings);
  assert.equal(lights.textContent, 'Φώτα αναμμένα: 0');
  assert.equal(temperatureChip.textContent, '22 °C');
  assert.equal(openings.textContent, 'Ανοιχτές πόρτες ή παράθυρα: 1');
  assert.equal(rows(card)[0], row);
});

test('shows a room icon when the configuration has one', () => {
  const card = document.createElement('hestia-community');
  card.setConfig({
    type: 'custom:hestia-community',
    hestia: {
      version: 2,
      rooms: [{ id: 'sample-room', label: 'Sample room', entities: ['light.example_lamp'], icon: 'mdi:sofa' }],
    },
  });
  card.hass = { states: states(), formatEntityState: (entity) => entity.state };
  document.body.append(card);
  const icon = card.shadowRoot.querySelector('.room-title ha-icon');
  assert.ok(icon, 'room icon is rendered');
  assert.equal(icon.getAttribute('icon'), 'mdi:sofa');
  assert.equal(icon.getAttribute('aria-hidden'), 'true');
  assert.equal(card.shadowRoot.querySelector('.room-title h2').textContent, 'Sample room');
});

test('mounts the app shell and keeps the room overview in the House tab', () => {
  const card = makeCard({ states: states(), formatEntityState: (entity) => entity.state });
  assert.ok(card.shadowRoot.querySelector('.app'), 'shell is rendered');
  assert.equal(card.shadowRoot.querySelectorAll('.rail-tab').length, 5);
  const home = card.shadowRoot.querySelector('#hestia-panel-home');
  const house = card.shadowRoot.querySelector('#hestia-panel-house');
  assert.ok(house.querySelector('.rooms'), 'room overview sits in the House tab');
  assert.equal(rows(card).length, 8);
  assert.equal(home.hidden, false);
  assert.equal(house.hidden, true);

  card.shadowRoot.querySelector('#hestia-tab-house').click();
  assert.equal(house.hidden, false);
  assert.equal(home.hidden, true);
});

test('does not render the shell for a card without rooms', () => {
  const card = document.createElement('hestia-community');
  card.setConfig({ type: 'custom:hestia-community', hestia: { version: 3, rooms: [] } });
  card.hass = { states: {}, locale: { language: 'en' } };
  document.body.append(card);
  assert.equal(card.shadowRoot.querySelector('.app'), null);
  assert.ok(card.shadowRoot.querySelector('.empty'));
});

test('renders no element that dispatches hestia-auto', () => {
  const card = makeCard({ states: states(), formatEntityState: (entity) => entity.state });
  const actions = [...card.shadowRoot.querySelectorAll('.rail-action')];
  assert.equal(actions.length, 1);
  assert.equal(actions[0].querySelector('.label').textContent, 'Assist');
});

test('mounts a hidden ambient overlay with the wake hint', () => {
  const card = makeCard({ states: states() });
  const ambient = card.shadowRoot.querySelector('.ambient');
  assert.ok(ambient);
  assert.equal(ambient.hidden, true);
  assert.equal(ambient.getAttribute('role'), 'dialog');
  assert.equal(ambient.querySelector('.ambient-wake').textContent, 'Touch to wake');
});

test('keeps the selected tab across a re-render', () => {
  const card = makeCard({ states: states() });
  card.shadowRoot.querySelector('#hestia-tab-climate').click();
  assert.equal(card.shadowRoot.querySelector('#hestia-panel-climate').hidden, false);
  card.setConfig(config);
  assert.equal(card.shadowRoot.querySelector('#hestia-panel-climate').hidden, false);
  assert.equal(card.shadowRoot.querySelector('#hestia-tab-climate').getAttribute('aria-current'), 'page');
});

test('collapses the rail when the viewport query matches and follows it', () => {
  const listeners = [];
  const original = window.matchMedia;
  window.matchMedia = (query) => {
    if (query === '(prefers-color-scheme: dark)' || query === '(pointer: coarse)') {
      return { matches: false, addEventListener: () => {}, removeEventListener: () => {} };
    }
    assert.equal(query, '(max-width: 600px)');
    return {
      matches: true,
      addEventListener: (type, listener) => listeners.push({ type, listener }),
      removeEventListener: () => {},
    };
  };
  try {
    const card = makeCard({ states: states() });
    const app = card.shadowRoot.querySelector('.app');
    assert.equal(app.classList.contains('app-compact'), true);
    assert.equal(card.shadowRoot.querySelector('.rail').classList.contains('rail-compact'), true);
    assert.equal(listeners.length, 1);
    assert.equal(listeners[0].type, 'change');
    listeners[0].listener({ matches: false });
    assert.equal(app.classList.contains('app-compact'), false);
  } finally {
    window.matchMedia = original;
  }
});
