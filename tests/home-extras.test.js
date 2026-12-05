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
await import('../src/card.js?home-extras');
console.info = originalInfo;

const rooms = [{
  id: 'sample-room',
  label: 'Sample room',
  entities: ['light.example_lamp'],
}];

const baseHestia = {
  version: 3,
  rooms,
  shoppingList: 'todo.example_list',
  announcements: {
    target: 'notify.example_phone',
    phrases: ['Dinner is ready', 'Leaving now'],
  },
};

const items = [
  { uid: 'one', summary: 'Example item', status: 'needs_action' },
  { uid: 'two', summary: 'Example done item', status: 'completed' },
];

function makeHass(calls, { listItems = items } = {}) {
  let listener;
  const unsubs = [];
  return {
    locale: { language: 'en' },
    states: {},
    callService: (...args) => calls.push(['service', ...args]),
    callWS: async (message) => {
      calls.push(['ws', message]);
      if (message.type === 'todo/item/list') return { items: listItems };
      return null;
    },
    connection: {
      subscribeMessage: async (callback, message) => {
        calls.push(['subscribe', message]);
        listener = callback;
        return () => unsubs.push(true);
      },
    },
    get listener() {
      return listener;
    },
    unsubs,
  };
}

function makeCard(calls, hestia = baseHestia) {
  const card = document.createElement('hestia-community');
  card.setConfig({ type: 'custom:hestia-community', hestia });
  const hass = makeHass(calls);
  card.__hass = hass;
  card.hass = hass;
  document.body.append(card);
  return card;
}

function settle() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

test('the shopping list subscribes, lists items and shows their done state', async () => {
  const calls = [];
  const card = makeCard(calls);
  await settle();

  assert.ok(calls.some(([kind, message]) => kind === 'subscribe'
    && message.type === 'todo/item/subscribe'
    && message.entity_id === 'todo.example_list'));
  assert.ok(calls.some(([kind, message]) => kind === 'ws'
    && message.type === 'todo/item/list'
    && message.entity_id === 'todo.example_list'));

  const rows = [...card.shadowRoot.querySelectorAll('.home-todo-item')];
  assert.deepEqual(rows.map((row) => row.textContent), ['Example item', 'Example done item']);
  assert.equal(rows[0].querySelector('input').checked, false);
  assert.equal(rows[1].querySelector('input').checked, true);
});

test('adding an item calls the todo websocket with the typed text', async () => {
  const calls = [];
  const card = makeCard(calls);
  await settle();
  const input = card.shadowRoot.querySelector('.home-todo-add input');
  input.value = 'Example new item';
  card.shadowRoot.querySelector('.home-todo-add button').click();

  const add = calls.find(([kind, message]) => kind === 'ws' && message.type === 'todo/item/add');
  assert.deepEqual(add[1], {
    type: 'todo/item/add',
    entity_id: 'todo.example_list',
    item: 'Example new item',
  });
  assert.equal(input.value, '');
});

test('ticking an item calls the todo websocket with its new state', async () => {
  const calls = [];
  const card = makeCard(calls);
  await settle();
  const checkbox = card.shadowRoot.querySelector('.home-todo-item input');
  checkbox.checked = true;
  checkbox.dispatchEvent(new window.Event('change'));

  const update = calls.find(([kind, message]) => kind === 'ws' && message.type === 'todo/item/update');
  assert.deepEqual(update[1], {
    type: 'todo/item/update',
    entity_id: 'todo.example_list',
    item: 'one',
    status: 'completed',
  });
});

test('the shopping list unsubscribes when the card is removed', async () => {
  const calls = [];
  const card = makeCard(calls);
  const hass = card.__hass;
  await settle();
  card.remove();
  assert.equal(hass.unsubs.length, 1);
});

test('reattaching the card subscribes again', async () => {
  const calls = [];
  const card = makeCard(calls);
  const hass = card.__hass;
  await settle();
  card.remove();
  assert.equal(hass.unsubs.length, 1);

  document.body.append(card);
  await settle();
  assert.equal(calls.filter(([kind]) => kind === 'subscribe').length, 2);

  card.remove();
  assert.equal(hass.unsubs.length, 2);
});

test('a rejected subscription is retried on the next update', async () => {
  const calls = [];
  const card = document.createElement('hestia-community');
  card.setConfig({ type: 'custom:hestia-community', hestia: baseHestia });
  let attempts = 0;
  const stop = () => {};
  const hass = {
    locale: { language: 'en' },
    states: {},
    callService: (...args) => calls.push(['service', ...args]),
    callWS: async (message) => {
      calls.push(['ws', message]);
      return { items: [] };
    },
    connection: {
      subscribeMessage: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error('connection is not ready');
        return stop;
      },
    },
  };
  card.hass = hass;
  document.body.append(card);
  await settle();
  assert.equal(attempts, 1);

  card.hass = { ...hass };
  await settle();
  assert.equal(attempts, 2);
});

test('an announcement sends the configured phrase to the configured target', async () => {
  const calls = [];
  const card = makeCard(calls);
  await settle();
  const button = [...card.shadowRoot.querySelectorAll('.home-announcement')]
    .find((node) => node.textContent === 'Dinner is ready');
  assert.ok(button);
  button.click();
  assert.deepEqual(calls.at(-1), ['service', 'notify', 'example_phone', { message: 'Dinner is ready' }]);
});

test('without a todo entity the list renders nothing and makes no websocket call', async () => {
  const calls = [];
  const hestia = { ...baseHestia };
  delete hestia.shoppingList;
  const card = makeCard(calls, hestia);
  await settle();

  assert.equal(card.shadowRoot.querySelector('.home-todo').hidden, true);
  assert.equal(calls.some(([kind, message]) => kind === 'subscribe'
    || (kind === 'ws' && String(message.type).startsWith('todo/'))), false);
});

test('without an announcement target or phrases the block renders nothing', () => {
  const calls = [];
  const card = makeCard(calls, { ...baseHestia, announcements: { target: 'notify.example_phone' } });
  assert.equal(card.shadowRoot.querySelector('.home-announcements').hidden, true);
  assert.equal(card.shadowRoot.querySelectorAll('.home-announcement').length, 0);
});
