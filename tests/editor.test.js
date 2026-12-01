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

const emptyConfig = { type: 'custom:hestia-community' };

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

test('first-time setup saves the devices selected in the discovered rooms', () => {
  const editor = makeEditor(emptyConfig);
  const fieldset = field(editor);
  assert.equal(fieldset.querySelector('legend').textContent, 'Sample room');
  const boxes = checkboxes(fieldset);
  assert.equal(boxes.length, 2);
  boxes[0].checked = true;
  const changes = collectChanges(editor);
  apply(editor);
  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0].config.hestia, {
    version: 1,
    rooms: [{ id: 'area-room', label: 'Sample room', entities: ['light.example_lamp'] }],
  });
  assert.equal(editor.querySelector('[role="status"]').textContent, 'Setup applied. Save this card to keep it.');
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
  assert.deepEqual(changes[0].config.hestia, { version: 1, rooms: [] });
});

test('reports an invalid saved configuration instead of rendering the form', () => {
  const editor = document.createElement('hestia-community-editor');
  editor.setConfig({ type: 'custom:hestia-community', hestia: { version: 2, rooms: [] } });
  editor.hass = hass;
  assert.equal(editor.querySelectorAll('fieldset').length, 0);
  assert.match(editor.querySelector('[role="status"]').textContent, /Restore valid configuration/);
});
