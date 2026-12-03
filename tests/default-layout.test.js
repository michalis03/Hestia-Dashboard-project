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
await import('../src/card.js?default-layout-behaviour');
console.info = originalInfo;

const { generateDefaultPlan, gridColumns, isPlanEmpty } = await import('../src/plan-layout.js');

const sampleRooms = [
  { id: 'area-sample-1', label: 'Sample room', entities: ['light.example_lamp', 'sensor.example_temperature'] },
  { id: 'area-sample-2', label: 'Second room', entities: ['light.example_ceiling', 'light.example_floor'] },
  { id: 'area-sample-3', label: 'Third room', entities: ['binary_sensor.example_door'] },
  { id: 'area-sample-4', label: 'Fourth room', entities: [] },
  { id: 'area-sample-5', label: 'Fifth room', entities: ['light.example_desk'] },
];

function pointInPolygon([x, y], points) {
  let inside = false;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index, index += 1) {
    const [x1, y1] = points[index];
    const [x2, y2] = points[previous];
    const crosses = (y1 > y) !== (y2 > y)
      && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1;
    if (crosses) inside = !inside;
  }
  return inside;
}

function bounds(points) {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

function overlaps(first, second) {
  const a = bounds(first);
  const b = bounds(second);
  return Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > 0
    && Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) > 0;
}

function centroid(points) {
  return points.reduce(
    ([sumX, sumY], [x, y]) => [sumX + x / points.length, sumY + y / points.length],
    [0, 0],
  );
}

function hass() {
  const states = {
    'light.example_lamp': { entity_id: 'light.example_lamp', state: 'on', attributes: {} },
    'light.example_ceiling': { entity_id: 'light.example_ceiling', state: 'off', attributes: {} },
    'light.example_floor': { entity_id: 'light.example_floor', state: 'off', attributes: {} },
    'light.example_desk': { entity_id: 'light.example_desk', state: 'off', attributes: {} },
    'binary_sensor.example_door': { entity_id: 'binary_sensor.example_door', state: 'off', attributes: {} },
    'sensor.example_temperature': { entity_id: 'sensor.example_temperature', state: '21', attributes: {} },
  };
  return { states, locale: { language: 'en' }, formatEntityState: (entity) => entity.state };
}

function makeCard(extra = {}) {
  const card = document.createElement('hestia-community');
  card.setConfig({
    type: 'custom:hestia-community',
    hestia: { version: 3, rooms: sampleRooms, ...extra },
  });
  card.hass = hass();
  document.body.append(card);
  return card;
}

test('picks a sensible column count for the number of rooms', () => {
  assert.equal(gridColumns(0), 1);
  assert.equal(gridColumns(1), 1);
  assert.equal(gridColumns(2), 2);
  assert.equal(gridColumns(3), 2);
  assert.equal(gridColumns(4), 2);
  assert.equal(gridColumns(5), 3);
  assert.equal(gridColumns(9), 3);
});

test('lays every room out inside the viewbox and without overlap', () => {
  const plan = generateDefaultPlan(sampleRooms);
  assert.equal(plan.rooms.length, sampleRooms.length);
  for (const { points } of plan.rooms) {
    for (const [x, y] of points) {
      assert.ok(x >= 0 && x <= 100, `x ${x} is inside the viewbox`);
      assert.ok(y >= 0 && y <= 100, `y ${y} is inside the viewbox`);
    }
  }
  for (let first = 0; first < plan.rooms.length; first += 1) {
    for (let second = first + 1; second < plan.rooms.length; second += 1) {
      assert.equal(
        overlaps(plan.rooms[first].points, plan.rooms[second].points),
        false,
        `${plan.rooms[first].room} does not overlap ${plan.rooms[second].room}`,
      );
    }
  }
});

test('puts every configured room in the plan exactly once, in area order', () => {
  const plan = generateDefaultPlan(sampleRooms);
  assert.deepEqual(plan.rooms.map(({ room }) => room), sampleRooms.map(({ id }) => id));
});

test('places each room label point inside its own polygon', () => {
  const plan = generateDefaultPlan(sampleRooms);
  for (const { room, points } of plan.rooms) {
    assert.ok(pointInPolygon(centroid(points), points), `${room} label point is inside`);
  }
});

test('spreads two lights in one room inside its polygon at different positions', () => {
  const plan = generateDefaultPlan(sampleRooms);
  const second = plan.rooms.find(({ room }) => room === 'area-sample-2');
  const lights = plan.devices.filter(({ entity }) => entity.startsWith('light.'));
  const inRoom = lights.filter(({ x, y }) => pointInPolygon([x, y], second.points));
  assert.equal(inRoom.length, 2);
  assert.notDeepEqual([inRoom[0].x, inRoom[0].y], [inRoom[1].x, inRoom[1].y]);
});

test('keeps a room with no lights and adds no markers for it', () => {
  const plan = generateDefaultPlan(sampleRooms);
  const fourth = plan.rooms.find(({ room }) => room === 'area-sample-4');
  assert.ok(fourth, 'the empty room still has a polygon');
  const inside = plan.devices.filter(({ x, y }) => pointInPolygon([x, y], fourth.points));
  assert.deepEqual(inside, []);
});

test('places every configured light exactly once', () => {
  const plan = generateDefaultPlan(sampleRooms);
  const expected = sampleRooms
    .flatMap(({ entities }) => entities)
    .filter((id) => id.startsWith('light.'));
  assert.deepEqual(plan.devices.map(({ entity }) => entity), expected);
});

test('produces an empty plan for an empty home', () => {
  for (const rooms of [[], undefined, null]) {
    const plan = generateDefaultPlan(rooms);
    assert.deepEqual(plan, { rooms: [], walls: [], devices: [], doors: [], fixtures: [] });
    assert.equal(isPlanEmpty(plan), true);
  }
});

test('is deterministic', () => {
  assert.deepEqual(generateDefaultPlan(sampleRooms), generateDefaultPlan(sampleRooms));
  assert.deepEqual(
    generateDefaultPlan(sampleRooms.map((room) => ({ ...room, entities: [...room.entities] }))),
    generateDefaultPlan(sampleRooms),
  );
});

test('recognises a drawn plan and an undrawn one', () => {
  assert.equal(isPlanEmpty(undefined), true);
  assert.equal(isPlanEmpty({}), true);
  assert.equal(isPlanEmpty({ rooms: [], walls: [] }), true);
  assert.equal(isPlanEmpty({ walls: [{ points: [[0, 0], [10, 0]] }] }), false);
  assert.equal(isPlanEmpty({ rooms: [{ room: 'sample-room', points: [[0, 0], [1, 0], [1, 1]] }] }), false);
  assert.equal(isPlanEmpty(generateDefaultPlan(sampleRooms)), false);
});

test('the card draws the generated plan in the House tab', () => {
  const card = makeCard();
  const polygons = [...card.shadowRoot.querySelectorAll('polygon.plan-room')];
  assert.equal(polygons.length, sampleRooms.length);
  assert.deepEqual(
    polygons.map((node) => node.dataset.room),
    sampleRooms.map(({ id }) => id),
  );
  assert.equal(card.shadowRoot.querySelectorAll('circle.plan-device').length, 4);
  assert.ok(card.shadowRoot.querySelector('#hestia-panel-house .plan'));
  assert.ok(card.shadowRoot.querySelector('#hestia-panel-house .rooms'));
});

test('a drawn plan is never replaced by the generated grid', () => {
  const drawn = {
    rooms: [{ room: 'area-sample-1', points: [[10, 10], [30, 10], [30, 30], [10, 30]] }],
  };
  const card = makeCard({ plan: drawn });
  const polygons = [...card.shadowRoot.querySelectorAll('polygon.plan-room')];
  assert.equal(polygons.length, 1);
  assert.equal(polygons[0].getAttribute('points'), '10,10 30,10 30,30 10,30');
});

test('an empty home keeps the empty state instead of a plan', () => {
  const card = document.createElement('hestia-community');
  card.setConfig({ type: 'custom:hestia-community', hestia: { version: 3, rooms: [] } });
  card.hass = hass();
  document.body.append(card);
  assert.equal(card.shadowRoot.querySelector('.plan'), null);
  assert.ok(card.shadowRoot.querySelector('.empty'));
});
