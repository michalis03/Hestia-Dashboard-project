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
globalThis.MouseEvent = window.MouseEvent;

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
  },
};

// Configured with no rooms, so the full editor (not the wizard) is shown.
const emptyConfig = { type: 'custom:hestia-community', hestia: { version: 2, rooms: [] } };

const savedConfig = {
  type: 'custom:hestia-community',
  hestia: {
    version: 2,
    rooms: [{ id: 'area-room', label: 'Sample room', entities: ['light.example_lamp'] }],
  },
  floorplan: {
    image: '/local/plan.png',
    rooms: { 'area-room': { x: 5, y: 10, width: 20, height: 15 } },
  },
};

function makeEditor(config, hassObject = hass) {
  const editor = document.createElement('hestia-community-editor');
  editor.setConfig(config);
  editor.hass = hassObject;
  return editor;
}

function prepend(editor) {
  return editor.querySelector('.floorplan-preview');
}

function placeButton(editor) {
  return [...editor.querySelectorAll('.room-controls button')]
    .find((control) => control.textContent === '⌖' || control.textContent === '✕');
}

function apply(editor) {
  [...editor.querySelectorAll('button')].find((node) => node.textContent === 'Apply setup').click();
}

function collectChanges(editor) {
  const changes = [];
  editor.addEventListener('config-changed', (event) => changes.push(event.detail));
  return changes;
}

test('restores a saved floor plan image and room areas', () => {
  const editor = makeEditor(savedConfig);
  assert.equal(editor.querySelector('.floorplan input[type="text"]').value, '/local/plan.png');
  assert.equal(prepend(editor).querySelector('img').getAttribute('src'), '/local/plan.png');

  const boxes = [...prepend(editor).querySelectorAll('.floorplan-room')];
  assert.equal(boxes.length, 1);
  assert.equal(boxes[0].textContent, 'Sample room');
  assert.equal(boxes[0].style.left, '5%');
  assert.equal(boxes[0].style.top, '10%');
  assert.equal(placeButton(editor).getAttribute('aria-label'), 'Remove Sample room from the floor plan');
});

test('matches the preview box to a non-3:2 image and resets on path changes', () => {
  const editor = makeEditor(savedConfig);
  const preview = prepend(editor);
  assert.equal(preview.style.aspectRatio, '3 / 2');

  const image = preview.querySelector('img');
  Object.defineProperty(image, 'naturalWidth', { value: 1200 });
  Object.defineProperty(image, 'naturalHeight', { value: 900 });
  image.dispatchEvent(new window.Event('load'));
  assert.equal(preview.style.aspectRatio, '1200 / 900');

  const input = editor.querySelector('.floorplan input[type="text"]');
  input.value = '/local/other.png';
  input.dispatchEvent(new window.Event('input'));
  assert.equal(preview.style.aspectRatio, '3 / 2');
});

test('places a room by clicking the preview and saves the percentages', () => {
  const editor = makeEditor(emptyConfig);
  const group = editor.querySelector('fieldset');
  group.querySelector('input[type="checkbox"]').checked = true;
  const place = placeButton(editor);
  assert.equal(place.getAttribute('aria-label'), 'Place Sample room on the floor plan');
  place.click();

  const preview = prepend(editor);
  preview.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 300 });
  preview.dispatchEvent(new window.MouseEvent('click', { clientX: 200, clientY: 150, bubbles: true }));

  const box = preview.querySelector('.floorplan-room');
  assert.ok(box, 'the placed room is drawn on the preview');
  assert.equal(box.textContent, 'Sample room');
  assert.equal(box.style.left, '39%');
  assert.equal(box.style.top, '42%');
  assert.equal(box.style.width, '22%');
  assert.equal(box.style.height, '16%');

  const changes = collectChanges(editor);
  apply(editor);
  assert.deepEqual(changes[0].config.floorplan, {
    rooms: { 'area-room': { x: 39, y: 42, width: 22, height: 16 } },
  });
});

test('keeps placed areas inside the plan at the edges', () => {
  const editor = makeEditor(emptyConfig);
  editor.querySelector('fieldset input[type="checkbox"]').checked = true;
  placeButton(editor).click();
  const preview = prepend(editor);
  preview.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 300 });

  preview.dispatchEvent(new window.MouseEvent('click', { clientX: 0, clientY: 0, bubbles: true }));
  let box = preview.querySelector('.floorplan-room');
  assert.equal(box.style.left, '0%');
  assert.equal(box.style.top, '0%');

  placeButton(editor).click(); // remove the first placement
  placeButton(editor).click(); // start placing again
  preview.dispatchEvent(new window.MouseEvent('click', { clientX: 400, clientY: 300, bubbles: true }));
  box = preview.querySelector('.floorplan-room');
  assert.equal(box.style.left, '78%');
  assert.equal(box.style.top, '84%');
});

test('removes a room from the plan and keeps the image', () => {
  const editor = makeEditor(savedConfig);
  assert.equal(placeButton(editor).getAttribute('aria-label'), 'Remove Sample room from the floor plan');
  placeButton(editor).click();
  assert.equal(prepend(editor).querySelectorAll('.floorplan-room').length, 0);

  const changes = collectChanges(editor);
  apply(editor);
  assert.deepEqual(changes[0].config.floorplan, { image: '/local/plan.png', rooms: {} });
});

test('does not add a floor plan when nothing is placed or chosen', () => {
  const editor = makeEditor(emptyConfig);
  editor.querySelector('fieldset input[type="checkbox"]').checked = true;
  const changes = collectChanges(editor);
  apply(editor);
  assert.equal('floorplan' in changes[0].config, false);
});

test('rejects a floor plan image that is not inside /local/', () => {
  const editor = makeEditor(emptyConfig);
  editor.querySelector('fieldset input[type="checkbox"]').checked = true;
  const image = editor.querySelector('.floorplan input[type="text"]');
  image.value = 'https://example.com/plan.png';
  image.dispatchEvent(new window.Event('input'));

  const changes = collectChanges(editor);
  apply(editor);
  assert.equal(changes.length, 0);
  assert.match(editor.querySelector('[role="status"]').textContent, /local/);
});

test('reports a saved floor plan that names an unknown room', () => {
  const editor = makeEditor({
    ...savedConfig,
    floorplan: { rooms: { kitchen: { x: 0, y: 0, width: 10, height: 10 } } },
  });
  assert.match(editor.querySelector('[role="status"]').textContent, /Restore valid configuration/);
});

test('localizes the floor plan controls', () => {
  const editor = makeEditor(emptyConfig, { ...hass, locale: { language: 'el' } });
  assert.equal(editor.querySelector('.floorplan h4').textContent, 'Κάτοψη');
  assert.equal(placeButton(editor).getAttribute('aria-label'), 'Τοποθέτηση Sample room στην κάτοψη');
});
