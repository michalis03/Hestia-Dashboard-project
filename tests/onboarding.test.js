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
await import('../src/card.js?onboarding-behaviour');
console.info = originalInfo;

function adminHass(overrides = {}) {
  return {
    user: { is_admin: true },
    areas: {
      living: { area_id: 'living', name: 'Sample room' },
      second: { area_id: 'second', name: 'Second room' },
    },
    devices: {},
    entities: {
      'light.example_lamp': { area_id: 'living' },
      'sensor.example_temperature': { area_id: 'living' },
      'switch.example_switch': { area_id: 'second' },
      'light.example_hall': {},
    },
    states: {
      'light.example_lamp': {
        entity_id: 'light.example_lamp',
        state: 'on',
        attributes: { friendly_name: 'Example lamp' },
      },
      'sensor.example_temperature': {
        entity_id: 'sensor.example_temperature',
        state: '21.5',
        attributes: { friendly_name: 'Example temperature' },
      },
      'switch.example_switch': {
        entity_id: 'switch.example_switch',
        state: 'off',
        attributes: { friendly_name: 'Example switch' },
      },
      'light.example_hall': {
        entity_id: 'light.example_hall',
        state: 'off',
        attributes: { friendly_name: 'Example hall light' },
      },
    },
    ...overrides,
  };
}

function makeCard(config, hass) {
  const card = document.createElement('hestia-community');
  card.setConfig(config);
  if (hass) card.hass = hass;
  document.body.append(card);
  return card;
}

function wizard(card) {
  return card.shadowRoot.querySelector('hestia-community-onboarding');
}

function boxes(root) {
  return [...root.querySelectorAll('input[type="checkbox"]')];
}

function press(root, label) {
  const control = [...root.querySelectorAll('button')]
    .find((node) => node.textContent === label || node.getAttribute('aria-label') === label);
  assert.ok(control, `button ${label} exists`);
  control.click();
}

function collectChanges(card) {
  const changes = [];
  card.addEventListener('config-changed', (event) => changes.push(event.detail));
  return changes;
}

function check(box) {
  box.checked = true;
  box.dispatchEvent(new window.Event('change'));
}

test('shows the three-step wizard to an administrator when the card has no configuration', () => {
  const card = makeCard({ type: 'custom:hestia-community' }, adminHass());
  const element = wizard(card);
  assert.ok(element, 'wizard is rendered');
  assert.equal(element.querySelector('.step').textContent, 'Step 1 of 3');
  assert.equal(element.querySelector('h2').textContent, 'Choose rooms');
  const list = boxes(element);
  assert.equal(list.length, 2);
  assert.equal(list[0].closest('label').textContent, 'Sample room');
  assert.equal(list[1].closest('label').textContent, 'Second room');
  assert.equal(element.querySelector('.actions button').disabled, true);
});

test('asks an administrator to set the card up for other users', () => {
  const card = makeCard({ type: 'custom:hestia-community' }, adminHass({ user: { is_admin: false } }));
  const element = wizard(card);
  assert.ok(element);
  assert.equal(boxes(element).length, 0);
  assert.match(element.textContent, /Only a Home Assistant administrator/);
});

test('saves the selected rooms, devices, names and order through config-changed', () => {
  const card = makeCard(
    { type: 'custom:hestia-community', view_layout: { position: 'main' } },
    adminHass(),
  );
  const changes = collectChanges(card);
  const element = wizard(card);

  const rooms = boxes(element);
  check(rooms[1]);
  check(rooms[0]);
  press(element, 'Next');

  const fieldsets = [...element.querySelectorAll('fieldset')];
  assert.deepEqual(fieldsets.map((group) => group.querySelector('legend').textContent), [
    'Second room', 'Sample room',
  ]);
  assert.ok(boxes(fieldsets[0]).every((box) => box.checked));
  const sampleDevices = boxes(fieldsets[1]);
  sampleDevices[1].checked = false;
  sampleDevices[1].dispatchEvent(new window.Event('change'));
  press(element, 'Next');

  const names = [...element.querySelectorAll('input[type="text"]')];
  assert.deepEqual(names.map((input) => input.value), ['Second room', 'Sample room']);
  names[0].value = 'Main room';
  names[0].dispatchEvent(new window.Event('input'));
  press(element, 'Move Sample room up');
  press(element, 'Apply to this card');

  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0].config, {
    type: 'custom:hestia-community',
    view_layout: { position: 'main' },
    hestia: {
      version: 2,
      rooms: [
        { id: 'area-living', label: 'Sample room', entities: ['light.example_lamp'] },
        { id: 'area-second', label: 'Main room', entities: ['switch.example_switch'] },
      ],
    },
  });
  assert.match(element.querySelector('[role="status"]').textContent, /open Edit dashboard/);
});

test('names the next save step because the card cannot save itself', () => {
  const card = makeCard({ type: 'custom:hestia-community' }, adminHass());
  const element = wizard(card);
  check(boxes(element)[0]);
  press(element, 'Next');
  press(element, 'Next');

  const labels = [...element.querySelectorAll('.actions button')].map((node) => node.textContent);
  assert.ok(labels.includes('Apply to this card'), 'the final button says what it does');
  assert.ok(!labels.includes('Create dashboard'), 'the final button no longer promises a dashboard');

  press(element, 'Apply to this card');
  const status = element.querySelector('[role="status"]').textContent;
  assert.match(status, /open Edit dashboard/);
  assert.match(status, /card's editor|add the card again/);
  assert.match(status, /press Save/);
  assert.doesNotMatch(status, /Setup applied\. Save this card/);
  assert.doesNotMatch(status, /kept|has been saved|is saved/);
});

test('localizes the apply button and the next step into Greek', () => {
  const card = makeCard(
    { type: 'custom:hestia-community' },
    adminHass({ locale: { language: 'el' } }),
  );
  const element = wizard(card);
  check(boxes(element)[0]);
  press(element, 'Επόμενο');
  press(element, 'Επόμενο');
  press(element, 'Εφαρμογή σε αυτή την κάρτα');
  const status = element.querySelector('[role="status"]').textContent;
  assert.match(status, /Επεξεργασία πίνακα ελέγχου/);
  assert.match(status, /Αποθήκευση/);
});

test('does not emit a configuration when no device is selected', () => {
  const card = makeCard({ type: 'custom:hestia-community' }, adminHass());
  const changes = collectChanges(card);
  const element = wizard(card);
  check(boxes(element)[0]);
  press(element, 'Next');
  for (const box of boxes(element)) {
    box.checked = false;
    box.dispatchEvent(new window.Event('change'));
  }
  press(element, 'Next');
  press(element, 'Apply to this card');
  assert.equal(changes.length, 0);
  assert.equal(
    element.querySelector('[role="status"]').textContent,
    'Select at least one device before applying it to the card.',
  );
});

test('moves rooms with the order buttons and disables them at the ends', () => {
  const card = makeCard({ type: 'custom:hestia-community' }, adminHass());
  const element = wizard(card);
  const rooms = boxes(element);
  check(rooms[0]);
  check(rooms[1]);
  press(element, 'Next');
  press(element, 'Next');

  const rows = [...element.querySelectorAll('.order-row')];
  const up = (row) => row.querySelectorAll('button')[0];
  const down = (row) => row.querySelectorAll('button')[1];
  assert.equal(up(rows[0]).disabled, true);
  assert.equal(down(rows[1]).disabled, true);
  assert.equal(up(rows[0]).getAttribute('aria-label'), 'Move Sample room up');
  assert.equal(down(rows[0]).getAttribute('aria-label'), 'Move Sample room down');

  down(rows[0]).click();
  assert.deepEqual(
    [...element.querySelectorAll('input[type="text"]')].map((input) => input.value),
    ['Second room', 'Sample room'],
  );
  const moved = [...element.querySelectorAll('.order-row')];
  assert.equal(up(moved[0]).disabled, true);
  assert.equal(down(moved[1]).disabled, true);

  press(element, 'Back');
  assert.equal(element.querySelector('h2').textContent, 'Choose devices');
  assert.equal(element.querySelectorAll('fieldset').length, 2);
  press(element, 'Back');
  assert.equal(element.querySelector('h2').textContent, 'Choose rooms');
  assert.ok(boxes(element).every((box) => box.checked));
  assert.equal(element.querySelector('.actions button').disabled, false);
});

test('shows a message when no area has a compatible device', () => {
  const card = makeCard(
    { type: 'custom:hestia-community' },
    adminHass({ areas: {}, entities: {}, states: {} }),
  );
  const element = wizard(card);
  assert.equal(element.querySelectorAll('input[type="checkbox"]').length, 0);
  assert.match(element.textContent, /No rooms with compatible devices/);
});

test('localizes the wizard into Greek', () => {
  const card = makeCard({ type: 'custom:hestia-community' }, adminHass({ locale: { language: 'el' } }));
  const element = wizard(card);
  assert.equal(element.querySelector('.step').textContent, 'Βήμα 1 από 3');
  assert.equal(element.querySelector('h2').textContent, 'Επιλέξτε δωμάτια');
  assert.equal(element.querySelector('.actions button').textContent, 'Επόμενο');
});

test('keeps a configured card out of the wizard', () => {
  const card = makeCard({
    type: 'custom:hestia-community',
    hestia: {
      version: 1,
      rooms: [{ id: 'area-living', label: 'Sample room', entities: ['light.example_lamp'] }],
    },
  }, adminHass());
  assert.equal(wizard(card), null);
  assert.ok(card.shadowRoot.querySelector('.rooms'));
});

test('recovers when Home Assistant supplies the registries after an empty start', () => {
  const card = makeCard({ type: 'custom:hestia-community' });
  card.hass = { user: { is_admin: true }, areas: {}, entities: {}, devices: {}, states: {} };
  const element = wizard(card);
  assert.match(element.textContent, /No rooms with compatible devices/);

  card.hass = adminHass();
  assert.equal(wizard(card), element);
  const list = boxes(element);
  assert.equal(list.length, 2);
  assert.equal(list[0].closest('label').textContent, 'Sample room');
  assert.equal(list[1].closest('label').textContent, 'Second room');
  assert.equal(element.querySelector('.actions button').disabled, true);
});

test('keeps the wizard state when hass updates after rooms were discovered', () => {
  const card = makeCard({ type: 'custom:hestia-community' }, adminHass());
  const element = wizard(card);
  check(boxes(element)[0]);
  press(element, 'Next');
  const fieldsets = element.querySelectorAll('fieldset');
  assert.equal(fieldsets.length, 1);

  card.hass = adminHass({ states: { ...adminHass().states } });
  assert.equal(element.querySelector('h2').textContent, 'Choose devices');
  assert.equal(element.querySelectorAll('fieldset').length, 1);
  assert.equal(element, wizard(card));
});
