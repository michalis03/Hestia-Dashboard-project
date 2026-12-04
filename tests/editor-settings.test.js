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
  areas: {},
  devices: {},
  entities: {},
  user: { name: 'Example user' },
  states: {
    'light.example_lamp': {
      entity_id: 'light.example_lamp',
      state: 'off',
      attributes: { friendly_name: 'Example lamp' },
    },
    'sensor.example_temperature': {
      entity_id: 'sensor.example_temperature',
      state: '21.5',
      attributes: { friendly_name: 'Example temperature' },
    },
    'weather.example_home': {
      entity_id: 'weather.example_home',
      state: 'sunny',
      attributes: { friendly_name: 'Example weather' },
    },
    'todo.example_list': {
      entity_id: 'todo.example_list',
      state: '1',
      attributes: { friendly_name: 'Example list' },
    },
    'media_player.example_speaker': {
      entity_id: 'media_player.example_speaker',
      state: 'idle',
      attributes: { friendly_name: 'Example speaker' },
    },
    'input_boolean.example_empty': {
      entity_id: 'input_boolean.example_empty',
      state: 'off',
      attributes: { friendly_name: 'Example empty flag' },
    },
    'person.example_alex': {
      entity_id: 'person.example_alex',
      state: 'home',
      attributes: { friendly_name: 'Example person' },
    },
  },
};

const rooms = [{ id: 'living', label: 'Sample room', entities: ['light.example_lamp'] }];

const settings = {
  theme: 'midnight',
  weather: 'weather.example_home',
  shoppingList: 'todo.example_list',
  mediaPlayer: 'media_player.example_speaker',
  houseEmpty: 'input_boolean.example_empty',
  announcements: { target: 'notify.example_phone', phrases: ['Dinner is ready'] },
  watchList: ['light.example_lamp', 'sensor.example_temperature'],
  presence: { person: 'person.example_alex', user: 'Example user' },
  moods: [{
    name: 'Reading light',
    icon: 'mdi:book-open-page-variant',
    colour: '#a33d12',
    service: 'light.turn_on',
  }],
};

function makeEditor(hestia) {
  const editor = document.createElement('hestia-community-editor');
  editor.setConfig({ type: 'custom:hestia-community', hestia: { version: 3, rooms, ...hestia } });
  editor.hass = hass;
  return editor;
}

function changes(editor) {
  const emitted = [];
  editor.addEventListener('config-changed', (event) => emitted.push(event.detail.config));
  return emitted;
}

function apply(editor) {
  const button = [...editor.querySelectorAll('button')]
    .find((node) => node.textContent === 'Apply setup');
  button.click();
}

function setValue(editor, labelText, value) {
  const row = [...editor.querySelectorAll('.settings-row')]
    .find((node) => node.querySelector('span')?.textContent === labelText);
  assert.ok(row, `settings row ${labelText} exists`);
  const control = row.querySelector('select, input, textarea');
  control.value = value;
  control.dispatchEvent(new window.Event(control.tagName === 'SELECT' ? 'change' : 'input'));
}

test('the card editor restores and round-trips every app setting', () => {
  const editor = makeEditor(settings);
  const emitted = changes(editor);
  apply(editor);

  assert.equal(emitted.length, 1);
  const hestia = emitted[0].hestia;
  for (const key of ['theme', 'weather', 'shoppingList', 'mediaPlayer', 'houseEmpty']) {
    assert.equal(hestia[key], settings[key]);
  }
  assert.deepEqual(hestia.announcements, settings.announcements);
  assert.deepEqual(hestia.watchList, settings.watchList);
  assert.deepEqual(hestia.presence, settings.presence);
  assert.deepEqual(hestia.moods, settings.moods);
});

test('moods are editable in the card editor and round-trip', () => {
  const editor = makeEditor(settings);
  const emitted = changes(editor);

  const row = editor.querySelector('.mood-row');
  const name = row.querySelector('input[type="text"]');
  name.value = 'Evening light';
  name.dispatchEvent(new window.Event('input'));

  const add = [...editor.querySelectorAll('button')].find((node) => node.textContent === 'Add mood');
  add.click();
  const added = [...editor.querySelectorAll('.mood-row')].at(-1);
  const inputs = [...added.querySelectorAll('input[type="text"]')];
  inputs[0].value = 'Away';
  inputs[0].dispatchEvent(new window.Event('input'));
  inputs[2].value = 'scene.turn_on';
  inputs[2].dispatchEvent(new window.Event('input'));

  apply(editor);
  assert.equal(emitted.length, 1);
  assert.deepEqual(emitted[0].hestia.moods, [
    {
      name: 'Evening light',
      icon: 'mdi:book-open-page-variant',
      colour: '#a33d12',
      service: 'light.turn_on',
    },
    { name: 'Away', icon: 'mdi:star', colour: '#a33d12', service: 'scene.turn_on' },
  ]);
});

test('clearing an app setting removes it from the emitted configuration', () => {
  const editor = makeEditor(settings);
  const emitted = changes(editor);
  for (const label of [
    'Weather entity', 'Theme', 'Shopping list', 'Media player', '"House empty" entity',
    'Announcement target', 'Announcement phrases, one per line', 'Watch list (entity IDs, comma separated)',
    'Person entity', 'Home Assistant user',
  ]) {
    setValue(editor, label, '');
  }
  apply(editor);

  const hestia = emitted[0].hestia;
  for (const key of ['theme', 'weather', 'shoppingList', 'mediaPlayer', 'houseEmpty',
    'announcements', 'watchList', 'presence']) {
    assert.equal(Object.hasOwn(hestia, key), false, `${key} is removed`);
  }
  assert.deepEqual(hestia.moods, settings.moods);
});
