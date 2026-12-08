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
  entities: { 'light.example_lamp': { area_id: 'room' } },
  states: {
    'light.example_lamp': {
      entity_id: 'light.example_lamp',
      state: 'on',
      attributes: { friendly_name: 'Example lamp' },
    },
  },
  locale: { language: 'en' },
};

const rooms = [{
  id: 'area-room',
  label: 'Sample room',
  entities: ['light.example_lamp'],
}];

function makeEditor(moods) {
  const editor = document.createElement('hestia-community-editor');
  const hestia = { version: 3, rooms };
  if (moods) hestia.moods = moods;
  editor.setConfig({ type: 'custom:hestia-community', hestia });
  editor.hass = hass;
  return editor;
}

function rows(editor) {
  return [...editor.querySelectorAll('.mood-row')];
}

function inputs(row) {
  return [...row.querySelectorAll('input, select')];
}

function collectChanges(editor) {
  const changes = [];
  editor.addEventListener('config-changed', (event) => changes.push(event.detail.config));
  return changes;
}

function press(root, label) {
  const control = [...root.querySelectorAll('button')]
    .find((button) => button.textContent === label);
  assert.ok(control, `button "${label}" exists`);
  control.click();
}

test('the editor restores a saved mood', () => {
  const editor = makeEditor([{
    name: 'Reading light',
    icon: 'mdi:book-open-page-variant',
    colour: '#a33d12',
    service: 'light.turn_on',
  }]);
  const [row] = rows(editor);
  const [name, icon, colour, mode, value, confirm] = inputs(row);
  assert.equal(name.value, 'Reading light');
  assert.equal(icon.value, 'mdi:book-open-page-variant');
  assert.equal(colour.value, '#a33d12');
  assert.equal(mode.value, 'service');
  assert.equal(value.value, 'light.turn_on');
  assert.equal(confirm.checked, false);
});

test('an added script mood is saved with its confirmation', () => {
  const editor = makeEditor();
  const changes = collectChanges(editor);
  press(editor, 'Add mood');
  const [row] = rows(editor);
  const [name, icon, colour, mode, value, confirm] = inputs(row);
  name.value = 'Good night';
  name.dispatchEvent(new window.Event('input'));
  icon.value = 'mdi:weather-night';
  icon.dispatchEvent(new window.Event('input'));
  colour.value = '#2b4a6f';
  colour.dispatchEvent(new window.Event('input'));
  mode.value = 'script';
  mode.dispatchEvent(new window.Event('change'));
  value.value = 'script.example_good_night';
  value.dispatchEvent(new window.Event('input'));
  confirm.checked = true;
  confirm.dispatchEvent(new window.Event('change'));

  press(editor, 'Apply setup');
  assert.deepEqual(changes[0].hestia.moods, [{
    name: 'Good night',
    icon: 'mdi:weather-night',
    colour: '#2b4a6f',
    script: 'script.example_good_night',
    confirm: true,
  }]);
});

test('removing every mood removes the moods field', () => {
  const editor = makeEditor([{
    name: 'Reading light',
    icon: 'mdi:book-open-page-variant',
    colour: '#a33d12',
    service: 'light.turn_on',
  }]);
  const changes = collectChanges(editor);
  const remove = [...rows(editor)[0].querySelectorAll('button')].at(-1);
  remove.click();
  assert.equal(rows(editor).length, 0);
  press(editor, 'Apply setup');
  assert.equal(Object.hasOwn(changes[0].hestia, 'moods'), false);
});

test('an incomplete mood is dropped instead of invalidating the card', () => {
  const editor = makeEditor();
  const changes = collectChanges(editor);
  press(editor, 'Add mood');
  press(editor, 'Apply setup');
  assert.equal(Object.hasOwn(changes[0].hestia, 'moods'), false);
});
