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
await import('../src/card.js?plan-editor');
console.info = originalInfo;

const { createPlanEditor } = await import('../src/plan-editor.js');
const { saveSetup } = await import('../src/dashboard.js');

const lamp = { entity_id: 'light.example_lamp', state: 'on', attributes: { friendly_name: 'Example lamp' } };
const second = {
  entity_id: 'light.example_second',
  state: 'off',
  attributes: { friendly_name: 'Example second lamp' },
};
const hass = {
  locale: { language: 'en' },
  states: {
    'light.example_lamp': lamp,
    'light.example_second': second,
  },
};

const hestia = {
  version: 3,
  theme: 'daylight',
  rooms: [{
    id: 'sample-room',
    label: 'Sample room',
    entities: ['light.example_lamp', 'light.example_second'],
  }],
};

const cardConfig = () => ({ type: 'custom:hestia-community', hestia: structuredClone(hestia) });

function button(root, label) {
  const found = [...root.querySelectorAll('button')].find((node) => node.textContent === label);
  assert.ok(found, `button "${label}" exists`);
  return found;
}

function press(root, label) {
  button(root, label).click();
}

function click(canvas, x, y) {
  canvas.dispatchEvent(new window.MouseEvent('click', { clientX: x, clientY: y, bubbles: true }));
}

function key(node, keyName, options = {}) {
  node.dispatchEvent(new window.KeyboardEvent('keydown', {
    key: keyName, bubbles: true, cancelable: true, ...options,
  }));
}

function settle() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function makeEditor(config = cardConfig(), hassObject = hass) {
  const editor = document.createElement('hestia-community-editor');
  editor.setConfig(config);
  editor.hass = hassObject;
  return editor;
}

function collectChanges(editor) {
  const changes = [];
  editor.addEventListener('config-changed', (event) => changes.push(event.detail.config));
  return changes;
}

function canvasOf(root) {
  const canvas = root.querySelector('svg.plan-editor-canvas');
  assert.ok(canvas, 'the plan canvas exists');
  return canvas;
}

function directEditor(options = {}) {
  return createPlanEditor({
    hass,
    hestia,
    plan: options.plan,
    onSave: options.onSave,
    onClose: options.onClose,
  });
}

test('the editor draws a room polygon and emits the plan through config-changed', async () => {
  const editor = makeEditor();
  const changes = collectChanges(editor);
  const root = editor.querySelector('.plan-editor');
  const canvas = canvasOf(root);

  click(canvas, 10, 10);
  click(canvas, 40, 10);
  click(canvas, 40, 40);
  press(root, 'Finish room');
  assert.equal(root.querySelectorAll('polygon.plan-editor-room').length, 1);

  press(root, 'Save plan');
  await settle();

  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0].hestia.plan.rooms, [{
    room: 'sample-room',
    points: [[10, 10], [40, 10], [40, 40]],
  }]);
  assert.equal(root.querySelector('[role="status"]').textContent, 'Plan applied. Save this card to keep it.');
});

test('the editor refuses to close a room with fewer than three points', () => {
  const editor = makeEditor();
  const root = editor.querySelector('.plan-editor');
  const canvas = canvasOf(root);

  click(canvas, 10, 10);
  click(canvas, 40, 10);
  press(root, 'Finish room');

  assert.equal(root.querySelectorAll('polygon.plan-editor-room').length, 0);
  assert.equal(root.querySelector('[role="status"]').textContent, 'A room needs at least three points.');
});

test('a wall snaps to an existing wall endpoint so corners are shared', async () => {
  const editor = makeEditor();
  const changes = collectChanges(editor);
  const root = editor.querySelector('.plan-editor');
  const canvas = canvasOf(root);

  press(root, 'Wall');
  click(canvas, 10, 50);
  click(canvas, 50, 50);
  click(canvas, 52, 50);
  click(canvas, 80, 80);
  press(root, 'Save plan');
  await settle();

  assert.deepEqual(changes[0].hestia.plan.walls, [
    { points: [[10, 50], [50, 50]] },
    { points: [[50, 50], [80, 80]] },
  ]);
});

test('pointer placements snap to the whole-percent grid', async () => {
  const editor = makeEditor();
  const changes = collectChanges(editor);
  const root = editor.querySelector('.plan-editor');
  const canvas = canvasOf(root);

  click(canvas, 10.4, 20.6);
  click(canvas, 40.4, 20.6);
  click(canvas, 40.4, 40.6);
  press(root, 'Finish room');
  press(root, 'Door');
  click(canvas, 33.3, 66.6);
  press(root, 'Save plan');
  await settle();

  assert.deepEqual(changes[0].hestia.plan.rooms[0].points, [[10, 21], [40, 21], [40, 41]]);
  assert.deepEqual(changes[0].hestia.plan.doors, [{ x: 33, y: 67 }]);
});

test('devices are added, moved and removed without replacing the other marker', async () => {
  const editor = makeEditor();
  const changes = collectChanges(editor);
  const root = editor.querySelector('.plan-editor');
  const canvas = canvasOf(root);

  press(root, 'Device');
  click(canvas, 20, 20);
  const select = root.querySelector('select[aria-label="Device to place"]');
  select.value = 'light.example_second';
  select.dispatchEvent(new window.Event('change'));
  click(canvas, 70, 70);

  const markers = [...root.querySelectorAll('.plan-editor-device')];
  assert.equal(markers.length, 2);
  const [first, rest] = markers;

  // Keyboard only: Enter selects a marker, arrows move it, Delete removes it.
  key(first, 'Enter');
  key(canvas, 'ArrowRight');
  assert.equal(first.getAttribute('cx'), '21');
  assert.equal(rest.getAttribute('cx'), '70');
  assert.equal(root.querySelectorAll('.plan-editor-device')[0], first, 'the moved marker keeps its node');
  assert.equal(root.querySelectorAll('.plan-editor-device')[1], rest, 'the other marker is untouched');

  key(canvas, 'Delete');
  assert.equal(root.querySelectorAll('.plan-editor-device').length, 1);
  assert.equal(root.querySelector('.plan-editor-device'), rest);

  press(root, 'Save plan');
  await settle();
  assert.deepEqual(changes[0].hestia.plan.devices, [
    { entity: 'light.example_second', x: 70, y: 70 },
  ]);
  assert.deepEqual(changes[0].hestia.rooms[0].entities, [
    'light.example_lamp', 'light.example_second',
  ], 'removing a marker keeps the entity in its room');
});

test('out-of-bounds input is clamped into the viewbox, not dropped', async () => {
  const editor = makeEditor();
  const changes = collectChanges(editor);
  const root = editor.querySelector('.plan-editor');
  const canvas = canvasOf(root);

  press(root, 'Door');
  click(canvas, 150, -20);
  press(root, 'Save plan');
  await settle();

  assert.deepEqual(changes[0].hestia.plan.doors, [{ x: 100, y: 0 }]);
});

test('undo restores an operation and keeps at most twenty steps', () => {
  const editor = directEditor();
  const root = editor.root;
  const canvas = canvasOf(root);

  press(root, 'Device');
  click(canvas, 20, 20);
  assert.equal(editor.getPlan().devices.length, 1);
  editor.undo();
  assert.equal(editor.getPlan().devices.length, 0);
  assert.equal(editor.getUndoDepth(), 0);

  press(root, 'Door');
  for (let index = 1; index <= 25; index += 1) click(canvas, index * 2, 50);
  assert.equal(editor.getUndoDepth(), 20);
  for (let index = 0; index < 25; index += 1) editor.undo();
  assert.equal(editor.getUndoDepth(), 0);
  assert.equal(editor.getPlan().doors.length, 5);

  click(canvas, 90, 50);
  assert.equal(editor.getPlan().doors.length, 6);
  key(canvas, 'z', { ctrlKey: true });
  assert.equal(editor.getPlan().doors.length, 5);
});

test('a plan that names an unknown room is rejected with a message', async () => {
  let saves = 0;
  const editor = directEditor({ onSave: () => { saves += 1; } });
  const root = editor.root;
  const canvas = canvasOf(root);

  click(canvas, 10, 10);
  click(canvas, 40, 10);
  click(canvas, 40, 40);
  press(root, 'Finish room');
  editor.getPlan().rooms[0].room = 'missing-room';

  await editor.save();
  assert.equal(saves, 0);
  assert.match(root.querySelector('[role="status"]').textContent, /configured room ID/);
});

test('saving reports the dashboard result and errors', async () => {
  const success = directEditor({ onSave: async () => ({ ok: true }) });
  await success.save();
  assert.equal(success.root.querySelector('[role="status"]').textContent, 'Plan saved.');

  const refused = directEditor({ onSave: async () => ({ ok: false }) });
  await refused.save();
  assert.equal(
    refused.root.querySelector('[role="status"]').textContent,
    'The plan could not be saved. Open the card editor to try again.',
  );

  const thrown = directEditor({ onSave: async () => { throw new Error('save rejected'); } });
  await thrown.save();
  assert.equal(
    thrown.root.querySelector('[role="status"]').textContent,
    'The plan could not be saved. Open the card editor to try again.',
  );
});

test('applying the room form afterwards keeps the plan saved by the editor', async () => {
  const editor = makeEditor();
  const changes = collectChanges(editor);
  const root = editor.querySelector('.plan-editor');
  const canvas = canvasOf(root);

  click(canvas, 10, 10);
  click(canvas, 40, 10);
  click(canvas, 40, 40);
  press(root, 'Finish room');
  press(root, 'Save plan');
  await settle();
  press(editor, 'Apply setup');
  await settle();

  assert.equal(changes.length, 2);
  assert.deepEqual(changes[1].hestia.plan.rooms[0].points, [[10, 10], [40, 10], [40, 40]]);
});

test('the Greek interface labels the plan editor', () => {
  const editor = makeEditor(cardConfig(), { ...hass, locale: { language: 'el' } });
  const root = editor.querySelector('.plan-editor');
  assert.equal(root.querySelector('h3').textContent, 'Επεξεργαστής κάτοψης');
  assert.ok(button(root, 'Ολοκλήρωση δωματίου'));
});

function dashboardHass(cards, { isAdmin = true, yaml = false, failSave = false } = {}) {
  const calls = [];
  let stored = { views: [{ cards: structuredClone(cards) }] };
  const dashboard = {
    user: { is_admin: isAdmin },
    config: yaml ? { lovelace: { mode: 'yaml' } } : {},
    callWS: async (message) => {
      calls.push(structuredClone(message));
      if (message.type === 'lovelace/config') return structuredClone(stored);
      if (message.type === 'lovelace/config/save') {
        if (failSave) throw new Error('save rejected');
        stored = structuredClone(message.config);
        return null;
      }
      throw new Error(`unexpected websocket call ${message.type}`);
    },
  };
  return { hass: dashboard, calls };
}

const location = { pathname: '/lovelace/0' };

test('the configured-card save path keeps every refusal intact', async () => {
  const current = cardConfig();
  const next = { ...structuredClone(current), hestia: { ...structuredClone(hestia), plan: { rooms: [] } } };

  const none = dashboardHass([]);
  assert.deepEqual(
    await saveSetup(none.hass, next, { current, location }),
    { ok: false, reason: 'card-not-unique' },
  );
  assert.ok(!none.calls.some((call) => call.type === 'lovelace/config/save'));

  const twice = dashboardHass([current, current]);
  assert.deepEqual(
    await saveSetup(twice.hass, next, { current, location }),
    { ok: false, reason: 'card-not-unique' },
  );
  assert.ok(!twice.calls.some((call) => call.type === 'lovelace/config/save'));

  const yaml = dashboardHass([current], { yaml: true });
  assert.deepEqual(
    await saveSetup(yaml.hass, next, { current, location }),
    { ok: false, reason: 'yaml-mode' },
  );
  assert.ok(!yaml.calls.some((call) => call.type === 'lovelace/config/save'));

  const failing = dashboardHass([current], { failSave: true });
  assert.deepEqual(
    await saveSetup(failing.hass, next, { current, location }),
    { ok: false, reason: 'save-failed' },
  );

  const nonAdmin = dashboardHass([current], { isAdmin: false });
  assert.deepEqual(
    await saveSetup(nonAdmin.hass, next, { current, location }),
    { ok: false, reason: 'not-admin' },
  );
  assert.equal(nonAdmin.calls.length, 0);
});

function makeCard(hassObject, config = cardConfig()) {
  const card = document.createElement('hestia-community');
  card.setConfig(config);
  card.hass = hassObject;
  document.body.append(card);
  return card;
}

test('an administrator can open the plan editor in the House tab and save it', async () => {
  const config = cardConfig();
  const { hass: dashboard, calls } = dashboardHass([config]);
  const card = makeCard({
    ...dashboard,
    ...hass,
    user: { is_admin: true },
    states: hass.states,
  }, config);

  const edit = [...card.shadowRoot.querySelectorAll('button')]
    .find((node) => node.textContent === 'Edit plan');
  assert.ok(edit, 'the House tab offers plan editing to an administrator');
  edit.click();

  const root = card.shadowRoot.querySelector('.plan-editor');
  const canvas = canvasOf(root);
  click(canvas, 10, 10);
  click(canvas, 40, 10);
  click(canvas, 40, 40);
  press(root, 'Finish room');
  press(root, 'Save plan');
  await settle();
  await settle();

  const save = calls.find((call) => call.type === 'lovelace/config/save');
  assert.ok(save, 'the plan is written through the dashboard save path');
  assert.deepEqual(save.config.views[0].cards[0].hestia.plan.rooms, [{
    room: 'sample-room',
    points: [[10, 10], [40, 10], [40, 40]],
  }]);
});

test('a non-administrator sees no plan editing entry point', () => {
  const config = cardConfig();
  const card = makeCard({
    ...hass,
    user: { is_admin: false },
  }, config);
  assert.equal(
    [...card.shadowRoot.querySelectorAll('button')].some((node) => node.textContent === 'Edit plan'),
    false,
  );
});
