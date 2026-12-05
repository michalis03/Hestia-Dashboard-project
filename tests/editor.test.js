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

const { HestiaEditor } = await import('../src/editor.js');
customElements.define('hestia-community-editor', HestiaEditor);

const hass = {
  areas: { room: { area_id: 'room', name: 'Sample room' } },
  devices: {},
  entities: {
    'light.example_lamp': { area_id: 'room' },
    'sensor.example_temperature': { area_id: 'room' },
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
  },
};

// A configured card with no rooms still uses the full editor; a card without a
// `hestia` key starts in the wizard.
const emptyConfig = { type: 'custom:hestia-community', hestia: { version: 2, rooms: [] } };
const newConfig = { type: 'custom:hestia-community' };

function makeEditor(config, hassObject = hass) {
  const editor = document.createElement('hestia-community-editor');
  editor.setConfig(config);
  editor.hass = hassObject;
  return editor;
}

function field(editor) {
  return editor.querySelectorAll('fieldset')[0];
}

function nameInput(fieldset) {
  return [...fieldset.querySelectorAll('input')].find((input) => input.type !== 'checkbox');
}

function checkboxes(fieldset) {
  return [...fieldset.querySelectorAll('input')].filter((input) => input.type === 'checkbox');
}

function labels(fieldset) {
  return [...fieldset.querySelectorAll('label')].map((label) => label.textContent);
}

function apply(editor) {
  const button = [...editor.querySelectorAll('button')].find((node) => node.textContent === 'Apply setup');
  button.click();
}

function collectChanges(editor) {
  const changes = [];
  editor.addEventListener('config-changed', (event) => changes.push(event.detail));
  return changes;
}

function press(root, label) {
  const control = [...root.querySelectorAll('button')]
    .find((node) => node.textContent === label || node.getAttribute('aria-label') === label);
  assert.ok(control, `button ${label} exists`);
  control.click();
}

test('first-time setup in the editor runs the four-step wizard and emits config-changed', () => {
  const editor = makeEditor(newConfig);
  const wizard = editor.querySelector('hestia-community-onboarding');
  assert.ok(wizard, 'the wizard is rendered');
  assert.equal(wizard.querySelector('.step').textContent, 'Step 1 of 4');
  const boxes = [...wizard.querySelectorAll('input[type="checkbox"]')];
  assert.equal(boxes.length, 1, 'step 1 lists rooms');
  assert.equal(boxes[0].closest('label').textContent, 'Sample room');
  boxes[0].checked = true;
  boxes[0].dispatchEvent(new window.Event('change'));

  const changes = collectChanges(editor);
  press(wizard, 'Next');
  press(wizard, 'Next');
  press(wizard, 'Next');
  press(wizard, 'Apply to this card');

  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0].config, {
    type: 'custom:hestia-community',
    hestia: {
      version: 3,
      rooms: [{
        id: 'area-room',
        label: 'Sample room',
        entities: ['light.example_lamp', 'sensor.example_temperature'],
      }],
    },
  });
  assert.equal(wizard.querySelector('[role="status"]').textContent, 'Setup applied. Save this card to keep it.');
});

test('the editor wizard works for a non-admin, because the dialog owns the save', () => {
  const editor = makeEditor(newConfig, { ...hass, user: { is_admin: false } });
  const wizard = editor.querySelector('hestia-community-onboarding');
  assert.ok(wizard, 'the wizard is rendered');
  assert.equal(wizard.querySelectorAll('input[type="checkbox"]').length, 1);
  assert.equal(wizard.querySelector('[role="status"]').textContent, '', 'no administrator-only message');
});

test('reopening a saved configuration restores names and selections', () => {
  const editor = makeEditor({
    type: 'custom:hestia-community',
    hestia: { version: 1, rooms: [{ id: 'area-room', label: 'My room', entities: ['light.example_lamp'] }] },
  });
  const fieldset = field(editor);
  assert.equal(fieldset.querySelector('legend').textContent, 'My room');
  assert.equal(nameInput(fieldset).value, 'My room');
  const boxes = checkboxes(fieldset);
  assert.equal(boxes.length, 2);
  assert.equal(boxes[0].checked, true);
  assert.equal(boxes[1].checked, false);
});

test('renaming a room is saved in the emitted configuration', () => {
  const editor = makeEditor({
    type: 'custom:hestia-community',
    hestia: { version: 1, rooms: [{ id: 'area-room', label: 'My room', entities: ['light.example_lamp'] }] },
  });
  nameInput(field(editor)).value = 'Renamed room';
  const changes = collectChanges(editor);
  apply(editor);
  assert.equal(changes[0].config.hestia.rooms[0].label, 'Renamed room');
  assert.deepEqual(changes[0].config.hestia.rooms[0].entities, ['light.example_lamp']);
});

test('keeps a saved entity that disappeared from Home Assistant', () => {
  const editor = makeEditor({
    type: 'custom:hestia-community',
    hestia: {
      version: 1,
      rooms: [{
        id: 'area-room',
        label: 'Sample room',
        entities: ['light.example_lamp', 'switch.example_gone'],
      }],
    },
  });
  const fieldset = field(editor);
  assert.ok(labels(fieldset).includes('switch.example_gone'));
  const boxes = checkboxes(fieldset);
  assert.equal(boxes.length, 3);
  assert.equal(boxes[0].checked, true);
  assert.equal(boxes[1].checked, true);
  const changes = collectChanges(editor);
  apply(editor);
  assert.deepEqual(changes[0].config.hestia.rooms[0].entities, ['light.example_lamp', 'switch.example_gone']);
});

test('does not offer an entity twice when it is both saved and discovered', () => {
  const editor = makeEditor({
    type: 'custom:hestia-community',
    hestia: { version: 1, rooms: [{ id: 'area-room', label: 'Sample room', entities: ['light.example_lamp'] }] },
  });
  const fieldset = field(editor);
  assert.equal(labels(fieldset).filter((text) => text === 'Example lamp').length, 1);
  assert.equal(checkboxes(fieldset).length, 2);
});

test('an empty home shows the no-devices status and saves an empty configuration', () => {
  const editor = makeEditor(emptyConfig, {});
  assert.equal(editor.querySelectorAll('fieldset').length, 0);
  assert.equal(
    editor.querySelector('[role="status"]').textContent,
    'No compatible devices were found. You can save an empty dashboard.',
  );
  const changes = collectChanges(editor);
  apply(editor);
  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0].config.hestia, { version: 3, rooms: [] });
});

test('reports an invalid saved configuration instead of rendering the form', () => {
  const editor = document.createElement('hestia-community-editor');
  editor.setConfig({ type: 'custom:hestia-community', hestia: { version: 4, rooms: [] } });
  editor.hass = hass;
  assert.equal(editor.querySelectorAll('fieldset').length, 0);
  assert.match(editor.querySelector('[role="status"]').textContent, /Restore valid configuration/);
});

const secondRoomHass = {
  areas: { room: { area_id: 'room', name: 'Sample room' }, hall: { area_id: 'hall', name: 'Hall' } },
  devices: {},
  entities: {
    'light.example_lamp': { area_id: 'room' },
    'switch.example_switch': { area_id: 'hall' },
  },
  states: {
    'light.example_lamp': {
      entity_id: 'light.example_lamp',
      state: 'on',
      attributes: { friendly_name: 'Example lamp' },
    },
    'switch.example_switch': {
      entity_id: 'switch.example_switch',
      state: 'off',
      attributes: { friendly_name: 'Example switch' },
    },
  },
};

function fieldsets(editor) {
  return [...editor.querySelectorAll('fieldset')];
}

function legends(editor) {
  return fieldsets(editor).map((group) => group.querySelector('legend').textContent);
}

function controls(group) {
  return group.querySelectorAll('.room-controls button');
}

function textInputs(group) {
  return [...group.querySelectorAll('input[type="text"]')];
}

test('reorders rooms with the move buttons and keeps unapplied edits', () => {
  const editor = makeEditor(emptyConfig, secondRoomHass);
  assert.deepEqual(legends(editor), ['Sample room', 'Hall']);
  for (const group of fieldsets(editor)) group.querySelector('input[type="checkbox"]').checked = true;
  textInputs(fieldsets(editor)[0])[0].value = 'Renamed room';

  controls(fieldsets(editor)[0])[1].click();
  assert.deepEqual(legends(editor), ['Hall', 'Sample room']);
  assert.equal(textInputs(fieldsets(editor)[1])[0].value, 'Renamed room');

  const changes = collectChanges(editor);
  apply(editor);
  assert.deepEqual(changes[0].config.hestia.rooms.map((room) => room.label), ['Hall', 'Renamed room']);

  const reopened = makeEditor(
    { type: 'custom:hestia-community', hestia: changes[0].config.hestia },
    secondRoomHass,
  );
  assert.deepEqual(legends(reopened), ['Hall', 'Renamed room']);
});

test('disables the move buttons at the ends and labels them', () => {
  const editor = makeEditor(emptyConfig, secondRoomHass);
  const groups = fieldsets(editor);
  assert.equal(controls(groups[0])[0].disabled, true);
  assert.equal(controls(groups[0])[1].disabled, false);
  assert.equal(controls(groups[1])[0].disabled, false);
  assert.equal(controls(groups[1])[1].disabled, true);
  assert.equal(controls(groups[0])[0].getAttribute('aria-label'), 'Move Sample room up');
  assert.equal(controls(groups[1])[1].getAttribute('aria-label'), 'Move Hall down');
});

test('saves a room icon and rejects one that is not an mdi icon', () => {
  const editor = makeEditor(emptyConfig);
  const group = field(editor);
  group.querySelector('input[type="checkbox"]').checked = true;
  const iconInput = textInputs(group)[1];
  assert.equal(iconInput.getAttribute('aria-label'), 'Icon for Sample room');
  iconInput.value = 'mdi:sofa';
  const changes = collectChanges(editor);
  apply(editor);
  assert.equal(changes[0].config.hestia.rooms[0].icon, 'mdi:sofa');

  const invalid = makeEditor(emptyConfig);
  const invalidGroup = field(invalid);
  invalidGroup.querySelector('input[type="checkbox"]').checked = true;
  textInputs(invalidGroup)[1].value = 'sofa';
  const invalidChanges = collectChanges(invalid);
  apply(invalid);
  assert.equal(invalidChanges.length, 0);
  assert.equal(invalid.querySelector('[role="status"]').textContent, 'A room icon must look like mdi:home.');
});

test('restores a saved room icon in the editor', () => {
  const editor = makeEditor({
    type: 'custom:hestia-community',
    hestia: { version: 2, rooms: [
      { id: 'area-room', label: 'Sample room', entities: ['light.example_lamp'], icon: 'mdi:sofa' },
    ] },
  });
  assert.equal(textInputs(field(editor))[1].value, 'mdi:sofa');
});

const threeAreasHass = {
  areas: {
    living: { area_id: 'living', name: 'Living Room' },
    bedroom: { area_id: 'bedroom', name: 'Bedroom' },
    office: { area_id: 'office', name: 'Office' },
    hall: { area_id: 'hall', name: 'Hall' },
  },
  devices: {},
  entities: {
    'light.example_lamp': { area_id: 'living' },
    'sensor.example_temperature': { area_id: 'living' },
    'light.example_bed': { area_id: 'bedroom' },
    'light.example_office': { area_id: 'office' },
    'light.example_new': { area_id: 'office' },
    'light.example_hall': { area_id: 'hall' },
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
    'light.example_bed': {
      entity_id: 'light.example_bed',
      state: 'off',
      attributes: { friendly_name: 'Example bed light' },
    },
    'light.example_office': {
      entity_id: 'light.example_office',
      state: 'off',
      attributes: { friendly_name: 'Example office light' },
    },
    'light.example_new': {
      entity_id: 'light.example_new',
      state: 'off',
      attributes: { friendly_name: 'Example new light' },
    },
    'light.example_hall': {
      entity_id: 'light.example_hall',
      state: 'off',
      attributes: { friendly_name: 'Example hall light' },
    },
  },
};

const threeAreasConfig = {
  type: 'custom:hestia-community',
  hestia: {
    version: 3,
    rooms: [
      { id: 'living', label: 'Living Room', entities: ['light.example_lamp'] },
      { id: 'bedroom', label: 'Bedroom', entities: ['light.example_bed'] },
      { id: 'office', label: 'Office', entities: ['light.example_office'] },
    ],
  },
};

function groupByLegend(editor, legend) {
  return fieldsets(editor).find((group) => group.querySelector('legend').textContent === legend);
}

test('an area whose id differs from the saved room merges by name', () => {
  const editor = makeEditor(threeAreasConfig, threeAreasHass);
  assert.deepEqual(legends(editor), ['Living Room', 'Bedroom', 'Office', 'Hall']);
  const office = groupByLegend(editor, 'Office');
  const choices = [...office.querySelectorAll('input[type="checkbox"]')];
  assert.equal(choices.length, 2);
  assert.equal(choices[0].parentElement.textContent.includes('Example office light'), true);
  assert.equal(choices[1].parentElement.textContent.includes('Example new light'), true);
  assert.equal(choices[0].checked, true);
  assert.equal(choices[1].checked, false);
});

test('saving keeps the saved selection and can add a newly discovered entity', () => {
  const editor = makeEditor(threeAreasConfig, threeAreasHass);
  const office = groupByLegend(editor, 'Office');
  const choices = [...office.querySelectorAll('input[type="checkbox"]')];
  choices[1].checked = true;
  const hall = groupByLegend(editor, 'Hall');
  hall.querySelector('input[type="checkbox"]').checked = true;
  const changes = collectChanges(editor);
  apply(editor);

  const saved = changes[0].config.hestia.rooms;
  assert.deepEqual(saved.map((room) => room.label), ['Living Room', 'Bedroom', 'Office', 'Hall']);
  assert.deepEqual(saved[2].entities, ['light.example_office', 'light.example_new']);
  assert.deepEqual(saved[3].entities, ['light.example_hall']);
});
