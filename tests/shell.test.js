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

const { createShell, shellTabs } = await import('../src/shell.js');

function hass(overrides = {}) {
  return {
    locale: { language: 'en' },
    user: { name: 'Sample user' },
    states: {},
    formatEntityState: (entity) => `formatted ${entity.state}`,
    ...overrides,
  };
}

function mount(shell) {
  document.body.append(shell.root);
  return shell;
}

test('renders the five rail tabs in order with exactly one active tab', () => {
  const shell = mount(createShell({ hass: hass() }));
  const tabs = [...shell.root.querySelectorAll('.rail-tab')];
  assert.deepEqual(
    tabs.map((tab) => tab.id),
    shellTabs.map((tab) => `hestia-tab-${tab.id}`),
  );
  assert.deepEqual(tabs.map((tab) => tab.querySelector('.label').textContent), [
    'Home', 'House', 'Climate', 'Music', 'System',
  ]);
  assert.equal(shell.view, 'home');
  assert.equal(tabs.filter((tab) => tab.getAttribute('aria-current') === 'page').length, 1);
  assert.equal(tabs[0].getAttribute('aria-current'), 'page');
  assert.equal(shell.panels.get('home').hidden, false);
  assert.equal(shell.panels.get('house').hidden, true);
  // The House tab is the card's own content, so the shell leaves it empty.
  assert.equal(shell.panels.get('house').children.length, 0);
  assert.equal(shell.panels.get('music').querySelector('.placeholder'), null);
  assert.ok(shell.panels.get('music').querySelector('.music-tab'));
});

test('switches tabs on click and moves the active marker', () => {
  const shell = mount(createShell({ hass: hass() }));
  shell.tabButtons.get('music').click();
  assert.equal(shell.view, 'music');
  assert.equal(shell.panels.get('music').hidden, false);
  assert.equal(shell.panels.get('home').hidden, true);
  assert.equal(shell.tabButtons.get('music').getAttribute('aria-current'), 'page');
  assert.equal(shell.tabButtons.get('home').getAttribute('aria-current'), null);
});

test('moves between tabs with the arrow, Home and End keys', () => {
  const shell = mount(createShell({ hass: hass() }));
  const tablist = shell.root.querySelector('.rail-tabs');
  const press = (key) => tablist.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true }));

  press('ArrowDown');
  assert.equal(shell.view, 'house');
  press('ArrowRight');
  assert.equal(shell.view, 'climate');
  press('ArrowUp');
  assert.equal(shell.view, 'house');
  press('ArrowLeft');
  assert.equal(shell.view, 'home');
  press('End');
  assert.equal(shell.view, 'system');
  press('Home');
  assert.equal(shell.view, 'home');
  press('Tab');
  assert.equal(shell.view, 'home');
});

test('greets the Home Assistant user, the mapped person or nobody', () => {
  const greeting = (shell) => shell.header.querySelector('.greeting').textContent;
  assert.equal(greeting(createShell({ hass: hass(), view: 'house' })), 'Hello, Sample user');
  assert.equal(greeting(createShell({ hass: hass({ user: undefined }), view: 'house' })), 'Hello');

  const presence = { person: 'person.example_mike', user: 'Sample user' };
  const states = {
    'person.example_mike': { state: 'home', attributes: { friendly_name: 'Sample person' } },
  };
  assert.equal(
    greeting(createShell({ hass: hass({ states }), hestia: { presence }, view: 'house' })),
    'Hello, Sample person',
  );
  assert.equal(
    greeting(createShell({
      hass: hass({
        states: { 'person.example_mike': { state: 'unavailable', attributes: { friendly_name: 'Sample person' } } },
      }),
      hestia: { presence },
      view: 'house',
    })),
    'Hello, Sample user',
  );
  assert.equal(
    greeting(createShell({
      hass: hass({ states }),
      hestia: { presence: { ...presence, user: 'Other user' } },
      view: 'house',
    })),
    'Hello, Sample user',
  );
});

test('updates the clock in place from the supplied time', () => {
  const shell = mount(createShell({ hass: hass(), view: 'house' }));
  const time = shell.header.querySelector('.clock-time');
  const date = shell.header.querySelector('.clock-date');
  const morning = new Date(2026, 0, 2, 9, 5);
  const evening = new Date(2026, 0, 2, 18, 45);

  shell.update(hass({ locale: { language: 'en-GB' } }), morning);
  assert.equal(time.textContent, morning.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
  assert.equal(date.textContent,
    morning.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }));
  const before = time.textContent;

  shell.update(hass({ locale: { language: 'en-GB' } }), evening);
  assert.notEqual(time.textContent, before);
  assert.equal(shell.header.querySelector('.clock-time'), time);
  assert.equal(shell.header.querySelector('.clock-date'), date);
});

test('shows the weather chip with the inside temperature, and hides it without weather', () => {
  const states = {
    'weather.example_home': { state: 'sunny', attributes: { friendly_name: 'Example weather' } },
    'sensor.example_temperature': { state: '21.5', attributes: { device_class: 'temperature' } },
  };
  const shell = mount(createShell({
    hass: hass({ states }),
    hestia: {
      weather: 'weather.example_home',
      rooms: [{ entities: ['light.example_lamp', 'sensor.example_temperature'] }],
    },
  }));
  const chip = shell.header.querySelector('.weather-chip');
  assert.equal(chip.hidden, false);
  assert.equal(chip.querySelector('.weather-text').textContent, 'formatted sunny');
  assert.equal(chip.querySelector('.weather-inside').hidden, false);
  assert.equal(chip.querySelector('.weather-inside').textContent, 'Inside formatted 21.5');

  const without = mount(createShell({ hass: hass(), hestia: { weather: 'weather.example_missing' } }));
  assert.equal(without.header.querySelector('.weather-chip').hidden, true);

  const withoutInside = mount(createShell({
    hass: hass({ states }),
    hestia: { weather: 'weather.example_home' },
  }));
  assert.equal(withoutInside.header.querySelector('.weather-inside').hidden, true);
});

test('dispatches hass-action with the assist action from both assist buttons', () => {
  const shell = mount(createShell({ hass: hass(), view: 'house' }));
  const actions = [];
  shell.root.addEventListener('hass-action', (event) => actions.push(event.detail));

  shell.header.querySelector('.header-action').click();
  shell.root.querySelectorAll('.rail-action')[0].click();
  assert.deepEqual(actions, [{ action: 'assist' }, { action: 'assist' }]);
});

test('renders Assist as the only rail action and no Auto button', () => {
  const shell = mount(createShell({ hass: hass() }));
  const actions = [...shell.root.querySelectorAll('.rail-action')];
  assert.deepEqual(
    actions.map((action) => action.querySelector('.label').textContent),
    ['Assist'],
  );
});

test('toggles the compact layout classes', () => {
  const shell = mount(createShell({ hass: hass(), compact: true }));
  assert.equal(shell.root.classList.contains('app-compact'), true);
  assert.equal(shell.rail.classList.contains('rail-compact'), true);
  shell.setCompact(false);
  assert.equal(shell.root.classList.contains('app-compact'), false);
  assert.equal(shell.rail.classList.contains('rail-compact'), false);
});

test('localizes the rail, the actions and the tabs into Greek', () => {
  const shell = mount(createShell({ hass: hass({ locale: { language: 'el' } }), view: 'house' }));
  assert.equal(shell.tabButtons.get('house').querySelector('.label').textContent, 'Σπίτι');
  assert.equal(shell.header.querySelector('.header-action .label').textContent, 'Βοηθός');
  assert.equal(shell.root.querySelectorAll('.rail-action').length, 1);
  assert.equal(shell.root.querySelectorAll('.rail-action')[0].querySelector('.label').textContent, 'Βοηθός');
  assert.equal(
    shell.panels.get('system').querySelector('.system-tab h2').textContent,
    'Σύστημα',
  );
});

test('renders the greeting, the date and the Assist button once on Home', () => {
  const shell = mount(createShell({ hass: hass() }));
  assert.equal(shell.root.querySelectorAll('.home-greeting').length, 1);
  assert.equal(shell.root.querySelectorAll('.home-date').length, 1);
  assert.equal(shell.root.querySelectorAll('.greeting').length, 0);
  assert.equal(shell.root.querySelectorAll('.clock-date').length, 0);
  assert.equal(shell.header.querySelectorAll('.header-action').length, 0);
  assert.equal(shell.root.querySelectorAll('.rail-action').length, 1);

  shell.tabButtons.get('house').click();
  assert.equal(shell.root.querySelectorAll('.home-greeting').length, 1);
  assert.equal(shell.root.querySelectorAll('.greeting').length, 1);
  assert.equal(shell.root.querySelectorAll('.clock-date').length, 1);
  assert.equal(shell.header.querySelectorAll('.header-action').length, 1);
  assert.equal(shell.root.querySelectorAll('.rail-action').length, 1);
  assert.equal(shell.header.querySelector('.greeting').textContent, 'Hello, Sample user');

  shell.tabButtons.get('home').click();
  assert.equal(shell.root.querySelectorAll('.greeting').length, 0);
  assert.equal(shell.root.querySelectorAll('.clock-date').length, 0);
  assert.equal(shell.header.querySelectorAll('.header-action').length, 0);
  assert.equal(shell.root.querySelectorAll('.rail-action').length, 1);
});

test('falls back to the user name when the mapped person entity is missing', () => {
  const shell = mount(createShell({
    hass: hass(),
    hestia: { presence: { person: 'person.example_missing', user: 'Sample user' } },
    view: 'house',
  }));
  assert.equal(shell.header.querySelector('.greeting').textContent, 'Hello, Sample user');
});

test('reports the selected tab and starts from the given view', () => {
  const selected = [];
  const shell = mount(createShell({
    hass: hass(),
    view: 'climate',
    onSelect: (view) => selected.push(view),
  }));
  assert.equal(shell.view, 'climate');
  assert.equal(shell.panels.get('climate').hidden, false);
  assert.equal(shell.panels.get('home').hidden, true);
  shell.tabButtons.get('system').click();
  assert.deepEqual(selected, ['climate', 'system']);
});
