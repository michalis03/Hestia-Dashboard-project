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

const { createShell } = await import('../src/shell.js');

const rooms = [{
  id: 'sample-room',
  label: 'Sample room',
  entities: [
    'light.example_lamp',
    'sensor.example_temperature',
    'sensor.example_battery',
    'light.example_unavailable',
    'binary_sensor.example_door',
    'binary_sensor.example_window',
    'update.example_core',
    'binary_sensor.example_connectivity',
  ],
}];

const lamp = { entity_id: 'light.example_lamp', state: 'on', attributes: { friendly_name: 'Example lamp' } };
const temperature = {
  entity_id: 'sensor.example_temperature',
  state: '21.5',
  attributes: { friendly_name: 'Example temperature', device_class: 'temperature', unit_of_measurement: '°C' },
};
const battery = {
  entity_id: 'sensor.example_battery',
  state: '12',
  attributes: { friendly_name: 'Example battery', device_class: 'battery', unit_of_measurement: '%' },
};
const unavailable = {
  entity_id: 'light.example_unavailable',
  state: 'unavailable',
  attributes: { friendly_name: 'Example unavailable lamp' },
};
const openDoor = {
  entity_id: 'binary_sensor.example_door',
  state: 'on',
  attributes: { friendly_name: 'Example door', device_class: 'door' },
};
const closedWindow = {
  entity_id: 'binary_sensor.example_window',
  state: 'off',
  attributes: { friendly_name: 'Example window', device_class: 'window' },
};
const updateEntity = {
  entity_id: 'update.example_core',
  state: 'on',
  attributes: { friendly_name: 'Core update' },
};
const offline = {
  entity_id: 'binary_sensor.example_connectivity',
  state: 'off',
  attributes: { friendly_name: 'Example connection', device_class: 'connectivity' },
};
const weather = {
  entity_id: 'weather.example_home',
  state: 'sunny',
  attributes: { friendly_name: 'Example weather', temperature: 12 },
};

function hass(states, extra = {}) {
  return {
    states,
    user: { name: 'Sample user' },
    locale: { language: 'en' },
    config: { unit_system: { temperature: '°C' } },
    formatEntityState: (entity) => (entity.attributes?.unit_of_measurement
      ? `${entity.state} ${entity.attributes.unit_of_measurement}`
      : entity.state),
    ...extra,
  };
}

function makeShell(hestiaExtra, hassObject) {
  return createShell({
    hass: hassObject,
    hestia: { version: 3, rooms, ...hestiaExtra },
    view: 'home',
  });
}

function rows(shell) {
  return [...shell.root.querySelectorAll('.home-needs-row')];
}

function problems() {
  return {
    'light.example_lamp': lamp,
    'sensor.example_temperature': temperature,
    'sensor.example_battery': battery,
    'light.example_unavailable': unavailable,
    'binary_sensor.example_door': openDoor,
    'binary_sensor.example_window': closedWindow,
  };
}

test('lists exactly the discovered problems and their entities', () => {
  const shell = makeShell({}, hass(problems()));
  const found = rows(shell);
  assert.equal(found.length, 3);
  assert.deepEqual(found.map((row) => row.textContent), [
    'Low battery: Example battery',
    'Unavailable: Example unavailable lamp',
    'Open: Example door',
  ]);
  assert.equal(shell.root.querySelector('.home-needs-empty').hidden, true);
  assert.equal(shell.root.querySelector('#hestia-panel-home .home-summary') !== null, true);
  assert.equal(shell.root.querySelector('#hestia-panel-home .placeholder'), null);
});

test('shows the empty state for a healthy home', () => {
  const shell = makeShell({}, hass({
    'light.example_lamp': lamp,
    'sensor.example_temperature': temperature,
    'binary_sensor.example_window': closedWindow,
  }));
  assert.equal(rows(shell).length, 0);
  const empty = shell.root.querySelector('.home-needs-empty');
  assert.equal(empty.hidden, false);
  assert.equal(empty.textContent, 'Nothing needs you right now.');
  assert.equal(shell.root.querySelector('.home-needs-list').hidden, true);
});

test('an optional watch list narrows the problems that are shown', () => {
  const narrowed = makeShell({ watchList: ['sensor.example_battery'] }, hass(problems()));
  assert.deepEqual(rows(narrowed).map((row) => row.textContent), ['Low battery: Example battery']);

  const quiet = makeShell({ watchList: ['light.example_lamp'] }, hass(problems()));
  assert.equal(rows(quiet).length, 0);
  assert.equal(quiet.root.querySelector('.home-needs-empty').hidden, false);
});

test('a row disappears when its condition clears', () => {
  const shell = makeShell({}, hass(problems()));
  assert.equal(rows(shell).length, 3);
  const fixed = problems();
  fixed['sensor.example_battery'] = {
    ...battery,
    state: '80',
    attributes: { ...battery.attributes, battery_level: 80 },
  };
  shell.update(hass(fixed));
  const found = rows(shell);
  assert.equal(found.length, 2);
  assert.ok(!found.some((row) => row.textContent.includes('Example battery')));
});

test('a row opens more-info for its entity', () => {
  const shell = makeShell({}, hass(problems()));
  const details = [];
  shell.root.addEventListener('hass-more-info', (event) => details.push(event.detail));
  rows(shell)[1].click();
  assert.deepEqual(details, [{ entityId: 'light.example_unavailable' }]);
});

test('update and connectivity problems appear when present', () => {
  const shell = makeShell({}, hass({
    ...problems(),
    'update.example_core': updateEntity,
    'binary_sensor.example_connectivity': offline,
  }));
  const text = rows(shell).map((row) => row.textContent);
  assert.ok(text.includes('Update available: Core update'));
  assert.ok(text.includes('Not connected: Example connection'));

  const settled = makeShell({}, hass({
    ...problems(),
    'update.example_core': { ...updateEntity, state: 'off' },
  }));
  assert.ok(!rows(settled).some((row) => row.textContent.includes('Core update')));
});

test('skips entities that the registry marks hidden', () => {
  const shell = makeShell({}, hass(problems(), {
    entities: { 'sensor.example_battery': { hidden: true } },
  }));
  assert.ok(!rows(shell).some((row) => row.textContent.includes('Example battery')));
});

test('shows the day summary with the greeting, weather and inside temperature', () => {
  const shell = makeShell(
    { weather: 'weather.example_home' },
    hass({ ...problems(), 'weather.example_home': weather }, {
      formatEntityState: (entity) => {
        if (entity.entity_id === 'weather.example_home') return 'Sunny';
        return entity.attributes?.unit_of_measurement
          ? `${entity.state} ${entity.attributes.unit_of_measurement}`
          : entity.state;
      },
    }),
  );
  assert.equal(shell.root.querySelector('.home-greeting').textContent, 'Hello, Sample user');
  assert.ok(shell.root.querySelector('.home-date').textContent.length > 0);
  assert.equal(shell.root.querySelector('.home-weather').hidden, false);
  assert.equal(shell.root.querySelector('.home-weather').textContent, 'Sunny · 12 °C');
  assert.equal(shell.root.querySelector('.home-inside').hidden, false);
  assert.equal(shell.root.querySelector('.home-inside').textContent, 'Inside 21.5 °C');

  const bare = makeShell({}, hass({ 'light.example_lamp': lamp }));
  assert.equal(bare.root.querySelector('.home-weather').hidden, true);
  assert.equal(bare.root.querySelector('.home-inside').hidden, true);
});

test('localizes the Home summary and the problem rows into Greek', () => {
  const shell = makeShell({}, hass(problems(), { locale: { language: 'el' } }));
  assert.equal(shell.root.querySelector('.home-needs h2').textContent, 'Χρειάζονται προσοχή');
  assert.ok(rows(shell).some((row) => row.textContent === 'Χαμηλή μπαταρία: Example battery'));

  const healthy = makeShell({}, hass({ 'light.example_lamp': lamp }, { locale: { language: 'el' } }));
  assert.equal(healthy.root.querySelector('.home-needs-empty').textContent, 'Δεν χρειάζεται τίποτα αυτή τη στιγμή.');
});

function unavailableEntity(id, name) {
  return { entity_id: id, state: 'unavailable', attributes: { friendly_name: name } };
}

test('skips diagnostic and config entities even when a room lists them', () => {
  const extraRooms = [{
    id: 'sample-room',
    label: 'Sample room',
    entities: ['sensor.example_diagnostic', 'sensor.example_config'],
  }];
  const shell = makeShell({ rooms: extraRooms }, hass({
    'sensor.example_diagnostic': unavailableEntity('sensor.example_diagnostic', 'Example diagnostic'),
    'sensor.example_config': unavailableEntity('sensor.example_config', 'Example config'),
  }, {
    entities: {
      'sensor.example_diagnostic': { entity_category: 'diagnostic' },
      'sensor.example_config': { entity_category: 'config' },
    },
  }));
  assert.equal(rows(shell).length, 0);
  assert.equal(shell.root.querySelector('.home-needs-empty').hidden, false);
});

test('skips problems on entities outside every room', () => {
  const extraRooms = [{ id: 'sample-room', label: 'Sample room', entities: ['light.example_lamp'] }];
  const shell = makeShell({ rooms: extraRooms }, hass({
    'light.example_lamp': lamp,
    'light.example_unavailable': unavailable,
  }));
  assert.equal(rows(shell).length, 0);
});

test('groups two problems on one device into one row', () => {
  const extraRooms = [{
    id: 'sample-room',
    label: 'Sample room',
    entities: ['light.example_unavailable', 'sensor.example_unavailable_two'],
  }];
  const shell = makeShell({ rooms: extraRooms }, hass({
    'light.example_unavailable': unavailable,
    'sensor.example_unavailable_two': unavailableEntity('sensor.example_unavailable_two', 'Example second'),
  }, {
    devices: { device: { name: 'Example device' } },
    entities: {
      'light.example_unavailable': { device_id: 'device' },
      'sensor.example_unavailable_two': { device_id: 'device' },
    },
  }));
  const found = rows(shell);
  assert.equal(found.length, 1);
  assert.equal(found[0].textContent, 'Unavailable: Example device');
});

test('a grouped row lists every problem kind on its device', () => {
  const extraRooms = [{
    id: 'sample-room',
    label: 'Sample room',
    entities: ['light.example_unavailable', 'sensor.example_battery'],
  }];
  const shell = makeShell({ rooms: extraRooms }, hass({
    'light.example_unavailable': unavailable,
    'sensor.example_battery': battery,
  }, {
    devices: { device: { name_by_user: 'Example device' } },
    entities: {
      'light.example_unavailable': { device_id: 'device' },
      'sensor.example_battery': { device_id: 'device' },
    },
  }));
  const found = rows(shell);
  assert.equal(found.length, 1);
  assert.equal(found[0].textContent, 'Example device · Low battery, Unavailable');
});

function deviceProblems(count, prefix) {
  const states = {};
  const entities = {};
  const devices = {};
  const roomEntities = [];
  for (let index = 1; index <= count; index += 1) {
    const id = `sensor.example_${prefix}_${index}`;
    states[id] = unavailableEntity(id, `Example ${prefix} ${index}`);
    entities[id] = { device_id: `device-${prefix}-${index}` };
    devices[`device-${prefix}-${index}`] = { name: `Example ${prefix} ${index}` };
    roomEntities.push(id);
  }
  return { states, entities, devices, roomEntities };
}

test('caps the list and counts the hidden rows', () => {
  const { states, entities, devices, roomEntities } = deviceProblems(8, 'alert');
  const extraRooms = [{ id: 'sample-room', label: 'Sample room', entities: roomEntities }];
  const shell = makeShell({ rooms: extraRooms }, hass(states, { devices, entities }));
  const found = rows(shell);
  assert.equal(found.length, 5);
  assert.equal(shell.root.querySelector('.home-needs-more').textContent, '+3 more');
  assert.equal(shell.root.querySelectorAll('.home-needs-list li').length, 6);
});

test('a low battery is not pushed out by other device problems', () => {
  const { states, entities, devices, roomEntities } = deviceProblems(7, 'alert');
  states['sensor.example_battery'] = battery;
  entities['sensor.example_battery'] = { device_id: 'device-battery' };
  devices['device-battery'] = { name: 'Example battery device' };
  roomEntities.push('sensor.example_battery');
  const extraRooms = [{ id: 'sample-room', label: 'Sample room', entities: roomEntities }];
  const shell = makeShell({ rooms: extraRooms }, hass(states, { devices, entities }));
  const found = rows(shell);
  assert.equal(found.length, 5);
  assert.equal(found[0].textContent, 'Low battery: Example battery device');
  assert.equal(shell.root.querySelector('.home-needs-more').textContent, '+3 more');
});
