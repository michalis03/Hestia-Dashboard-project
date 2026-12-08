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
await import('../src/card.js?polish');
console.info = originalInfo;

const rooms = [{ id: 'living', label: 'Sample room', entities: ['light.example_lamp'] }];
const plan = {
  rooms: [{ room: 'living', points: [[10, 10], [90, 10], [90, 90], [10, 90]] }],
  walls: [],
  devices: [{ entity: 'light.example_lamp', x: 50, y: 50 }],
  doors: [],
  fixtures: [],
};

function makeCard() {
  const card = document.createElement('hestia-community');
  card.setConfig({
    type: 'custom:hestia-community',
    hestia: { version: 3, rooms, plan },
  });
  card.hass = { locale: { language: 'en' }, states: {}, callService: () => {} };
  document.body.append(card);
  return card;
}

function makeEditor() {
  const editor = document.createElement('hestia-community-editor');
  editor.setConfig({ type: 'custom:hestia-community', hestia: { version: 3, rooms } });
  editor.hass = {
    locale: { language: 'en' },
    states: { 'light.example_lamp': { entity_id: 'light.example_lamp', state: 'off', attributes: { friendly_name: 'Example lamp' } } },
  };
  return editor;
}

test('room panel actions are compact themed buttons, not full-width bars', () => {
  const card = makeCard();
  const styles = card.shadowRoot.querySelector('.plan style').textContent;
  assert.match(styles, /\.plan-control-action \{[^}]*justify-self: start/);
  assert.match(styles, /\.plan-control-action \{[^}]*width: auto/);
  assert.match(styles, /\.plan-control-action \{[^}]*background: var\(--hestia-surface/);
  assert.match(styles, /\.plan-control-action \{[^}]*color: var\(--hestia-text/);
  assert.match(styles, /\.plan-control-action:focus-visible \{[^}]*var\(--hestia-accent/);
});

test('editor inputs, selects and checkboxes use the Hestia variables', () => {
  const editor = makeEditor();
  assert.equal(editor.classList.contains('hestia-editor'), true);
  const styles = editor.querySelector('style').textContent;
  for (const tag of ['input[type="text"]', 'input[type="color"]', 'select', 'textarea']) {
    assert.ok(styles.includes(`.hestia-editor ${tag}`), `${tag} is styled`);
  }
  assert.match(styles, /\.hestia-editor input\[type="checkbox"\] \{[^}]*accent-color: var\(--hestia-accent/);
  assert.match(styles, /background: var\(--hestia-background/);
  assert.match(styles, /color: var\(--hestia-text/);
  assert.match(styles, /border: 1px solid var\(--hestia-border/);
  assert.match(styles, /outline: 2px solid var\(--hestia-accent/);
  assert.match(styles, /border-radius: 6px/);
});
