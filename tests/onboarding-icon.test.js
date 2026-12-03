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
await import('../src/card.js?onboarding-icon-behaviour');
console.info = originalInfo;

function press(root, label) {
  const control = [...root.querySelectorAll('button')]
    .find((node) => node.textContent === label || node.getAttribute('aria-label') === label);
  assert.ok(control, `button ${label} exists`);
  control.click();
}

const hass = {
  user: { is_admin: true },
  areas: { living: { area_id: 'living', name: 'Sample room' } },
  devices: {},
  entities: { 'light.example_lamp': { area_id: 'living' } },
  states: {
    'light.example_lamp': {
      entity_id: 'light.example_lamp',
      state: 'on',
      attributes: { friendly_name: 'Example lamp' },
    },
  },
};

test('keeps a saved room icon when an existing setup is re-saved', () => {
  const element = document.createElement('hestia-community-onboarding');
  element.mode = 'editor';
  element.config = {
    type: 'custom:hestia-community',
    hestia: {
      version: 2,
      rooms: [{
        id: 'area-living',
        label: 'Sample room',
        entities: ['light.example_lamp'],
        icon: 'mdi:sofa',
      }],
    },
  };
  element.hass = hass;
  document.body.append(element);
  const changes = [];
  element.addEventListener('config-changed', (event) => changes.push(event.detail));

  press(element, 'Next');
  press(element, 'Next');
  press(element, 'Next');
  press(element, 'Apply to this card');

  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0].config.hestia.rooms, [{
    id: 'area-living',
    label: 'Sample room',
    entities: ['light.example_lamp'],
    icon: 'mdi:sofa',
  }]);
});
