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
  entities: {
    'light.example_lamp': {},
    'sensor.example_diagnostic': { entity_category: 'diagnostic' },
    'switch.example_config': { entity_category: 'config' },
  },
  states: {
    'light.example_lamp': {
      entity_id: 'light.example_lamp',
      state: 'on',
      attributes: { friendly_name: 'Example lamp' },
    },
    'sensor.example_diagnostic': {
      entity_id: 'sensor.example_diagnostic',
      state: '1',
      attributes: { friendly_name: 'Example diagnostic' },
    },
    'switch.example_config': {
      entity_id: 'switch.example_config',
      state: 'on',
      attributes: { friendly_name: 'Example config' },
    },
  },
};

test('the Unassigned devices list skips diagnostic and config entities', () => {
  const editor = document.createElement('hestia-community-editor');
  editor.setConfig({ type: 'custom:hestia-community', hestia: { version: 2, rooms: [] } });
  editor.hass = hass;
  const legends = [...editor.querySelectorAll('legend')].map((legend) => legend.textContent);
  assert.deepEqual(legends, ['Unassigned devices']);
  const unassigned = [...editor.querySelectorAll('fieldset')]
    .find((group) => group.querySelector('legend').textContent === 'Unassigned devices');
  const text = unassigned.textContent;
  assert.ok(text.includes('Example lamp'));
  assert.ok(!text.includes('Example diagnostic'));
  assert.ok(!text.includes('Example config'));
});
