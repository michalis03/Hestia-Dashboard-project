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
await import('../src/card.js?plan-height');
console.info = originalInfo;
const { createPlanEditor } = await import('../src/plan-editor.js');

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

function styleText(node) {
  return node.querySelector('style').textContent;
}

test('the House plan is capped to the viewport and keeps its square shape', () => {
  const card = makeCard();
  const planRoot = card.shadowRoot.querySelector('.plan');
  const styles = styleText(planRoot);
  assert.match(styles, /--hestia-plan-max: calc\(100vh - 13rem\)/);
  assert.match(styles, /\.plan-svg \{[^}]*max-height: var\(--hestia-plan-max\)/);
  assert.match(styles, /\.plan-svg \{[^}]*width: min\(100%, var\(--hestia-plan-max\)\)/);
  assert.match(styles, /\.plan-svg \{[^}]*aspect-ratio: 1 \/ 1/);
  assert.equal(card.shadowRoot.querySelector('.plan-svg').getAttribute('viewBox'), '0 0 100 100');
});

test('the plan editor keeps its toolbar visible and caps the canvas', () => {
  const editor = createPlanEditor({
    hass: { locale: { language: 'en' }, states: {} },
    hestia: { version: 3, rooms },
    plan,
    onSave: () => {},
    onClose: () => {},
  });
  const styles = styleText(editor.root);
  assert.match(styles, /--hestia-plan-editor-max: calc\(100vh - 16rem\)/);
  assert.match(styles, /\.plan-editor-toolbar \{[^}]*position: sticky/);
  assert.match(styles, /\.plan-editor-toolbar \{[^}]*top: 0/);
  assert.match(styles, /\.plan-editor-canvas \{[^}]*max-height: var\(--hestia-plan-editor-max\)/);
  assert.match(styles, /\.plan-editor-canvas \{[^}]*width: min\(100%, var\(--hestia-plan-editor-max\)\)/);
  assert.ok(editor.root.querySelector('.plan-editor-toolbar'));
  assert.equal(editor.root.querySelector('.plan-editor-canvas').getAttribute('viewBox'), '0 0 100 100');
});
