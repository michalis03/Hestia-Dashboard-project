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

const {
  ambientAllowed,
  ambientDefaultIdleSeconds,
  ambientEnabled,
  ambientMinWidth,
  automaticAmbient,
  createAmbient,
  houseIsEmpty,
  resolveAmbient,
} = await import('../src/ambient.js');

const emptyEntity = 'input_boolean.example_house_empty';

function hass(states = {}, extra = {}) {
  return {
    states,
    locale: { language: 'en' },
    formatEntityState: (entity) => `formatted ${entity.state}`,
    ...extra,
  };
}

function fakeTimers() {
  let next = 0;
  const timers = new Map();
  return {
    schedule(callback, delay) {
      next += 1;
      timers.set(next, { callback, delay });
      return next;
    },
    cancel(id) {
      timers.delete(id);
    },
    get size() {
      return timers.size;
    },
    get delay() {
      return [...timers.values()][0]?.delay;
    },
    get scheduled() {
      return next;
    },
    fire() {
      const entry = [...timers.values()][0];
      timers.delete([...timers.keys()][0]);
      entry?.callback();
    },
  };
}

test('turns on automatically only for a coarse pointer on a wide screen', () => {
  assert.equal(ambientMinWidth, 1024);
  assert.equal(automaticAmbient(true, 1024), true);
  assert.equal(automaticAmbient(true, 1600), true);
  assert.equal(automaticAmbient(true, 1023), false);
  assert.equal(automaticAmbient(false, 1920), false);
  assert.equal(automaticAmbient(undefined, 1920), false);
});

test('the setting forces ambient on or off regardless of the automatic decision', () => {
  assert.equal(ambientEnabled({ mode: 'on' }, false, 400), true);
  assert.equal(ambientEnabled({ mode: 'off' }, true, 1600), false);
  assert.equal(ambientEnabled({}, true, 1600), true);
  assert.equal(ambientEnabled({}, false, 1600), false);
  assert.equal(ambientEnabled(undefined, true, 900), false);
  assert.deepEqual(resolveAmbient(undefined), { mode: 'auto', idleSeconds: ambientDefaultIdleSeconds });
  assert.deepEqual(resolveAmbient({ mode: 'off' }), { mode: 'off', idleSeconds: ambientDefaultIdleSeconds });
});

test('a configured empty-house entity suppresses ambient mode', () => {
  const hestia = { houseEmpty: emptyEntity };
  assert.equal(houseIsEmpty(hass({ [emptyEntity]: { state: 'on' } }), hestia), true);
  assert.equal(houseIsEmpty(hass({ [emptyEntity]: { state: 'off' } }), hestia), false);
  assert.equal(houseIsEmpty(hass({ [emptyEntity]: { state: 'unavailable' } }), hestia), false);
  assert.equal(houseIsEmpty(hass({}), hestia), false);
  assert.equal(houseIsEmpty(hass({}), {}), false);

  assert.equal(ambientAllowed({ mode: 'on' }, false, 400, hass({}), {}), true);
  assert.equal(
    ambientAllowed({ mode: 'on' }, false, 400, hass({ [emptyEntity]: { state: 'on' } }), hestia),
    false,
  );
  assert.equal(
    ambientAllowed(undefined, true, 1600, hass({ [emptyEntity]: { state: 'off' } }), hestia),
    true,
  );
});

test('shows the dimmed overlay only when the idle timer fires', () => {
  const timers = fakeTimers();
  const ambient = createAmbient({
    hass: hass(),
    idleSeconds: 30,
    schedule: timers.schedule,
    cancel: timers.cancel,
  });
  ambient.update(hass(), true);
  assert.equal(timers.size, 1);
  assert.equal(timers.delay, 30_000);
  assert.equal(ambient.root.hidden, true);
  assert.equal(ambient.active, false);

  timers.fire();
  assert.equal(ambient.root.hidden, false);
  assert.equal(ambient.active, true);
});

test('does not schedule the overlay when the card does not allow it', () => {
  const timers = fakeTimers();
  const ambient = createAmbient({
    hass: hass(),
    idleSeconds: 30,
    schedule: timers.schedule,
    cancel: timers.cancel,
  });
  ambient.update(hass(), false);
  assert.equal(timers.size, 0);
  assert.equal(ambient.active, false);
  ambient.show();
  assert.equal(ambient.active, true);
  ambient.update(hass(), false);
  assert.equal(ambient.active, false);
  assert.equal(ambient.root.hidden, true);
});

test('input resets the idle timer', () => {
  const timers = fakeTimers();
  const ambient = createAmbient({
    hass: hass(),
    idleSeconds: 30,
    schedule: timers.schedule,
    cancel: timers.cancel,
  });
  ambient.update(hass(), true);
  const first = timers.scheduled;
  ambient.root.dispatchEvent(new window.Event('pointerdown'));
  assert.equal(timers.scheduled, first + 1);
  assert.equal(timers.size, 1);
  assert.equal(ambient.root.hidden, true);

  timers.fire();
  assert.equal(ambient.root.hidden, false);
});

test('a touch wakes the dimmed overlay and clears it', () => {
  const timers = fakeTimers();
  const ambient = createAmbient({
    hass: hass(),
    idleSeconds: 30,
    schedule: timers.schedule,
    cancel: timers.cancel,
  });
  ambient.update(hass(), true);
  timers.fire();
  assert.equal(ambient.active, true);

  ambient.root.dispatchEvent(new window.Event('pointerdown'));
  assert.equal(ambient.active, false);
  assert.equal(ambient.root.hidden, true);
  assert.equal(timers.size, 1);
});

test('renders the header clock format and the configured weather state', () => {
  const timers = fakeTimers();
  const states = { 'weather.example_home': { state: 'sunny', attributes: { friendly_name: 'Example weather' } } };
  const ambient = createAmbient({
    hass: hass(states),
    hestia: { weather: 'weather.example_home' },
    idleSeconds: 30,
    schedule: timers.schedule,
    cancel: timers.cancel,
  });
  const now = new Date(2026, 0, 2, 9, 5);
  ambient.update(hass(states), true, now);
  assert.equal(
    ambient.root.querySelector('.ambient-time').textContent,
    now.toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' }),
  );
  assert.equal(
    ambient.root.querySelector('.ambient-date').textContent,
    now.toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long' }),
  );
  assert.equal(ambient.root.querySelector('.ambient-weather').hidden, false);
  assert.equal(ambient.root.querySelector('.ambient-weather').textContent, 'formatted sunny');
  assert.equal(ambient.root.querySelector('.ambient-wake').textContent, 'Touch to wake');
  assert.equal(ambient.root.getAttribute('aria-label'), 'Ambient mode');

  ambient.update(hass(), true, now);
  assert.equal(ambient.root.querySelector('.ambient-weather').hidden, true);
  assert.equal(ambient.root.querySelector('.ambient-weather').textContent, '');
});

test('localizes the overlay into Greek', () => {
  const ambient = createAmbient({ hass: hass({}, { locale: { language: 'el' } }) });
  assert.equal(ambient.root.querySelector('.ambient-wake').textContent, 'Αγγίξτε για επιστροφή');
  assert.equal(ambient.root.getAttribute('aria-label'), 'Λειτουργία περιβάλλοντος');
  ambient.destroy();
});
