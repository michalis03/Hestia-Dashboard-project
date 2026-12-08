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

const { createShell } = await import('../src/shell.js');

const living = {
  entity_id: 'climate.example_living',
  state: 'heat',
  attributes: {
    friendly_name: 'Example living climate',
    current_temperature: 21,
    temperature: 20,
    min_temp: 15,
    max_temp: 25,
    target_temp_step: 0.5,
    current_humidity: 45,
    hvac_modes: ['off', 'heat', 'cool'],
  },
};

const bedroom = {
  entity_id: 'climate.example_bedroom',
  state: 'cool',
  attributes: {
    friendly_name: 'Example bedroom climate',
    current_temperature: 27,
    temperature: 23,
    min_temp: 16,
    max_temp: 28,
    target_temp_step: 0.5,
    current_humidity: 70,
    hvac_modes: ['off', 'cool'],
  },
};

function hass(states, extra = {}) {
  return {
    states,
    user: { name: 'Sample user' },
    locale: { language: 'en' },
    config: { unit_system: { temperature: '°C' } },
    callService: () => {},
    formatEntityState: (entity) => (entity.attributes?.unit_of_measurement
      ? `${entity.state} ${entity.attributes.unit_of_measurement}`
      : entity.state),
    ...extra,
  };
}

function makeShell(hassObject) {
  return createShell({
    hass: hassObject,
    hestia: { version: 3, rooms: [] },
    view: 'climate',
  });
}

function cards(shell) {
  return [...shell.root.querySelectorAll('.climate-card')];
}

function cardFor(shell, name) {
  return cards(shell).find((card) => card.querySelector('h3').textContent === name);
}

function steps(card) {
  return [...card.querySelectorAll('.climate-step')];
}

test('renders one card per climate entity with its target and state', () => {
  const shell = makeShell(hass({
    'climate.example_living': living,
    'climate.example_bedroom': bedroom,
  }));
  assert.equal(cards(shell).length, 2);
  const livingCard = cardFor(shell, 'Example living climate');
  assert.equal(livingCard.querySelector('.climate-target').textContent, '20 °C');
  assert.equal(livingCard.querySelector('.climate-state').textContent, 'heat · 21 °C');
  assert.equal(cardFor(shell, 'Example bedroom climate').querySelector('.climate-target').textContent, '23 °C');
  assert.equal(shell.root.querySelector('.climate-empty').hidden, true);
});

test('plus and minus call set_temperature with the step inside the limits', () => {
  const calls = [];
  const states = {
    'climate.example_living': living,
    'climate.example_bedroom': bedroom,
  };
  const shell = makeShell(hass(states, { callService: (...args) => calls.push(args) }));
  const livingCard = cardFor(shell, 'Example living climate');
  steps(livingCard)[1].click();
  steps(livingCard)[0].click();
  steps(cardFor(shell, 'Example bedroom climate'))[1].click();
  assert.deepEqual(calls, [
    ['climate', 'set_temperature', { entity_id: 'climate.example_living', temperature: 20.5 }],
    ['climate', 'set_temperature', { entity_id: 'climate.example_living', temperature: 19.5 }],
    ['climate', 'set_temperature', { entity_id: 'climate.example_bedroom', temperature: 23.5 }],
  ]);
});

test('disables the step at the minimum and maximum instead of clamping silently', () => {
  const atMax = { ...living, attributes: { ...living.attributes, temperature: 25 } };
  const shell = makeShell(hass({ 'climate.example_living': atMax }));
  const [decrease, increase] = steps(cardFor(shell, 'Example living climate'));
  assert.equal(increase.disabled, true);
  assert.equal(decrease.disabled, false);

  const atMin = { ...living, attributes: { ...living.attributes, temperature: 15 } };
  shell.update(hass({ 'climate.example_living': atMin }));
  const [lowDecrease, lowIncrease] = steps(cardFor(shell, 'Example living climate'));
  assert.equal(lowDecrease.disabled, true);
  assert.equal(lowIncrease.disabled, false);
});

test('the mode selector offers only supported modes and calls set_hvac_mode', () => {
  const calls = [];
  const shell = makeShell(hass({ 'climate.example_living': living }, {
    callService: (...args) => calls.push(args),
  }));
  const select = cardFor(shell, 'Example living climate').querySelector('.climate-mode');
  assert.deepEqual([...select.options].map((option) => option.value), ['off', 'heat', 'cool']);
  assert.equal(select.value, 'heat');
  select.value = 'cool';
  select.dispatchEvent(new window.Event('change'));
  assert.deepEqual(calls, [['climate', 'set_hvac_mode', {
    entity_id: 'climate.example_living',
    hvac_mode: 'cool',
  }]]);
});

test('shows plain comfort advice that follows temperature and humidity', () => {
  const shell = makeShell(hass({
    'climate.example_living': living,
    'climate.example_bedroom': bedroom,
  }));
  assert.equal(
    cardFor(shell, 'Example living climate').querySelector('.climate-advice').textContent,
    'The temperature is comfortable.',
  );
  assert.equal(
    cardFor(shell, 'Example bedroom climate').querySelector('.climate-advice').textContent,
    'The room is warm. Humidity is high.',
  );

  const dry = { ...bedroom, attributes: { ...bedroom.attributes, current_humidity: 20 } };
  shell.update(hass({ 'climate.example_bedroom': dry }));
  assert.equal(
    cardFor(shell, 'Example bedroom climate').querySelector('.climate-advice').textContent,
    'The room is warm. Humidity is low.',
  );

  const cold = { ...living, attributes: { ...living.attributes, current_temperature: 12 } };
  shell.update(hass({ 'climate.example_living': cold }));
  assert.equal(
    cardFor(shell, 'Example living climate').querySelector('.climate-advice').textContent,
    'The room is cool.',
  );

  const noReading = { ...living, attributes: { ...living.attributes, current_temperature: undefined } };
  shell.update(hass({ 'climate.example_living': noReading }));
  const advice = cardFor(shell, 'Example living climate').querySelector('.climate-advice');
  assert.equal(advice.hidden, true);
  assert.equal(advice.textContent, '');
});

test('two climate entities update independently', () => {
  const calls = [];
  const shell = makeShell(hass({
    'climate.example_living': living,
    'climate.example_bedroom': bedroom,
  }, { callService: (...args) => calls.push(args) }));
  steps(cardFor(shell, 'Example living climate'))[1].click();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][2].entity_id, 'climate.example_living');
});

test('shows an empty state when the home has no climate entity', () => {
  const shell = makeShell(hass({}));
  assert.equal(cards(shell).length, 0);
  const empty = shell.root.querySelector('.climate-empty');
  assert.equal(empty.hidden, false);
  assert.equal(empty.textContent, 'No climate entities were found.');
  assert.equal(shell.root.querySelector('.climate-list').hidden, true);
});

test('localizes the Climate tab into Greek', () => {
  const shell = makeShell(hass({ 'climate.example_living': living }, {
    locale: { language: 'el' },
  }));
  const panel = shell.panels.get('climate');
  assert.equal(panel.querySelector('.climate-tab h2').textContent, 'Κλίμα');
  assert.equal(
    cardFor(shell, 'Example living climate').querySelector('.climate-advice').textContent,
    'Η θερμοκρασία είναι άνετη.',
  );
  assert.equal(
    cardFor(shell, 'Example living climate').querySelector('.climate-mode').getAttribute('aria-label'),
    'Λειτουργία HVAC',
  );
});

test('hides a card whose entity disappears and survives a missing reading', () => {
  const shell = makeShell(hass({ 'climate.example_living': living }));
  const card = cardFor(shell, 'Example living climate');
  assert.equal(card.hidden, false);
  shell.update(hass({}));
  assert.equal(shell.root.contains(card), false);
  assert.equal(cards(shell).length, 0);
  assert.equal(shell.root.querySelector('.climate-empty').hidden, false);
});
