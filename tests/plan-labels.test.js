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
await import('../src/card.js?plan-labels');
console.info = originalInfo;
const { generateDefaultPlan } = await import('../src/plan-layout.js');
const { labelTouchesMarker } = await import('../src/plan-labels.js');

const rooms = [
  { id: 'living', label: 'Sample room', entities: ['light.example_lamp'] },
  { id: 'second', label: 'Second room', entities: ['light.example_second'] },
];

function makeHass(calls = []) {
  return {
    locale: { language: 'en' },
    states: {},
    callService: (...args) => calls.push(args),
  };
}

function cardForPlan(plan, roomList = rooms) {
  const card = document.createElement('hestia-community');
  card.setConfig({
    type: 'custom:hestia-community',
    hestia: { version: 3, rooms: roomList, plan },
  });
  card.hass = makeHass();
  document.body.append(card);
  return card;
}

function markers(card) {
  return [...card.shadowRoot.querySelectorAll('circle.plan-device')];
}

function labelAnchor(card) {
  const label = card.shadowRoot.querySelector('.plan-room-label');
  return {
    text: label.textContent,
    x: Number(label.getAttribute('x')),
    y: Number(label.getAttribute('y')),
  };
}

test('a device at the room centre never overlaps the room label', () => {
  const card = cardForPlan({
    rooms: [{ room: 'living', points: [[10, 10], [50, 10], [50, 50], [10, 50]] }],
    devices: [{ entity: 'light.example_lamp', x: 30, y: 30 }],
  });
  const anchor = labelAnchor(card);
  const marker = markers(card)[0];
  assert.equal(marker.getAttribute('cx'), '30');
  assert.equal(marker.getAttribute('cy'), '30');
  assert.equal(labelTouchesMarker(anchor.x, anchor.y, anchor.text, { x: 30, y: 30 }), false);
  assert.ok(anchor.x > 10 && anchor.x < 50 && anchor.y > 10 && anchor.y < 50);
});

test('labels clear several markers while every marker keeps its coordinates', () => {
  const card = cardForPlan({
    rooms: [{ room: 'living', points: [[10, 10], [50, 10], [50, 50], [10, 50]] }],
    devices: [
      { entity: 'light.example_lamp', x: 30, y: 30 },
      { entity: 'light.example_second', x: 20, y: 20 },
      { entity: 'light.example_third', x: 40, y: 40 },
    ],
  });
  const anchor = labelAnchor(card);
  for (const marker of markers(card)) {
    const device = { x: Number(marker.getAttribute('cx')), y: Number(marker.getAttribute('cy')) };
    assert.equal(labelTouchesMarker(anchor.x, anchor.y, anchor.text, device), false);
  }
  const positions = markers(card).map((marker) => [
    Number(marker.getAttribute('cx')), Number(marker.getAttribute('cy')),
  ]);
  assert.deepEqual(positions, [[30, 30], [20, 20], [40, 40]]);
});

test('every label in a generated plan clears every marker', () => {
  const roomList = [
    { id: 'living', label: 'Living room', entities: ['light.example_lamp', 'light.example_second'] },
    { id: 'office', label: 'Office', entities: ['light.example_third'] },
    { id: 'hall', label: 'Hall', entities: ['light.example_fourth'] },
  ];
  const plan = generateDefaultPlan(roomList);
  const card = cardForPlan(plan, roomList);
  const labels = [...card.shadowRoot.querySelectorAll('.plan-room-label')];
  const positions = markers(card).map((marker) => ({
    x: Number(marker.getAttribute('cx')), y: Number(marker.getAttribute('cy')),
  }));
  assert.equal(labels.length, 3);
  for (const label of labels) {
    const x = Number(label.getAttribute('x'));
    const y = Number(label.getAttribute('y'));
    for (const device of positions) {
      assert.equal(labelTouchesMarker(x, y, label.textContent, device), false);
    }
  }
  for (const device of plan.devices) {
    assert.ok(positions.some((marker) => marker.x === device.x && marker.y === device.y));
  }
});

test('a room without devices keeps its label centred', () => {
  const card = cardForPlan({
    rooms: [{ room: 'second', points: [[60, 10], [90, 10], [90, 50], [60, 50]] }],
    devices: [],
  });
  const anchor = labelAnchor(card);
  assert.equal(anchor.text, 'Second room');
  assert.ok(Math.abs(anchor.x - 75) <= 1.5);
  assert.ok(Math.abs(anchor.y - 30) <= 1.5);
  assert.equal(markers(card).length, 0);
});
