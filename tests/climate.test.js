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
await import('../src/card.js?climate-behaviour');
console.info = originalInfo;

const thermostat = {
  entity_id: 'climate.example_thermostat',
  state: 'heat',
  attributes: {
    friendly_name: 'Example thermostat',
    current_temperature: 19.5,
    temperature: 21,
    min_temp: 16,
    max_temp: 24,
    target_temp_step: 0.5,
  },
};
const unavailableThermostat = {
  entity_id: 'climate.example_unavailable',
  state: 'unavailable',
  attributes: {
    friendly_name: 'Example unavailable thermostat',
    temperature: 20,
    min_temp: 16,
    max_temp: 24,
  },
};

const config = {
  type: 'custom:hestia-community',
  hestia: {
    version: 1,
    rooms: [{
      id: 'climate-room',
      label: 'Climate room',
      entities: ['climate.example_thermostat', 'climate.example_unavailable', 'climate.example_missing'],
    }],
  },
};

function states() {
  return {
    'climate.example_thermostat': thermostat,
    'climate.example_unavailable': unavailableThermostat,
  };
}

function makeCard(hass) {
  const card = document.createElement('hestia-community');
  card.setConfig(config);
  card.hass = hass;
  document.body.append(card);
  return card;
}

function rows(card) {
  return [...card.shadowRoot.querySelectorAll('.row')];
}

function steps(row) {
  return row.querySelectorAll('.climate-step');
}

test('shows the HVAC mode, current and target temperature for climate rows', () => {
  const card = makeCard({
    states: states(),
    formatEntityState: (entity) => entity.state,
    formatEntityAttributeValue: (entity, attribute) => `${entity.attributes[attribute]} °C`,
  });
  const row = rows(card)[0];
  assert.equal(row.querySelector('.state').textContent, 'heat · 19.5 °C');
  assert.equal(row.querySelector('.climate-target').textContent, '21 °C');
  const group = row.querySelector('.climate');
  assert.equal(group.hidden, false);
  assert.equal(group.getAttribute('role'), 'group');
  assert.equal(group.getAttribute('aria-label'), 'Target temperature');
});

test('steps the target temperature with climate.set_temperature', () => {
  const calls = [];
  const details = [];
  const card = makeCard({
    states: states(),
    formatEntityState: (entity) => entity.state,
    callService: (...args) => calls.push(args),
  });
  card.addEventListener('hass-more-info', (event) => details.push(event.detail));
  const [decrease, increase] = steps(rows(card)[0]);
  decrease.click();
  increase.click();
  assert.deepEqual(calls, [
    ['climate', 'set_temperature', { entity_id: 'climate.example_thermostat', temperature: 20.5 }],
    ['climate', 'set_temperature', { entity_id: 'climate.example_thermostat', temperature: 21.5 }],
  ]);
  assert.deepEqual(details, []);
});

test('respects the target temperature step, minimum and maximum', () => {
  const calls = [];
  const callService = (...args) => calls.push(args);
  const atMax = {
    ...thermostat,
    attributes: { ...thermostat.attributes, temperature: 23.8, target_temp_step: undefined },
  };
  const card = makeCard({
    states: { ...states(), 'climate.example_thermostat': atMax },
    formatEntityState: (entity) => entity.state,
    callService,
  });
  steps(rows(card)[0])[1].click();
  assert.deepEqual(calls, [
    ['climate', 'set_temperature', { entity_id: 'climate.example_thermostat', temperature: 24 }],
  ]);

  const atMin = {
    ...thermostat,
    attributes: { ...thermostat.attributes, temperature: 16, target_temp_step: 1 },
  };
  card.hass = {
    states: { ...states(), 'climate.example_thermostat': atMin },
    formatEntityState: (entity) => entity.state,
    callService,
  };
  const [decrease, increase] = steps(rows(card)[0]);
  assert.equal(decrease.disabled, true);
  assert.equal(increase.disabled, false);
  decrease.click();
  assert.equal(calls.length, 1);
  increase.click();
  assert.deepEqual(calls[1], [
    'climate', 'set_temperature', { entity_id: 'climate.example_thermostat', temperature: 17 },
  ]);
});

test('disables the control for unavailable climate entities and hides it for missing ones', () => {
  const card = makeCard({ states: states(), formatEntityState: (entity) => entity.state });
  const unavailableRow = rows(card)[1];
  assert.equal(unavailableRow.querySelector('.climate').hidden, false);
  for (const button of steps(unavailableRow)) {
    assert.equal(button.disabled, true);
  }
  assert.equal(unavailableRow.querySelector('.climate-target').textContent, '20');
  assert.equal(rows(card)[2].querySelector('.climate').hidden, true);
});

test('shows a current temperature of zero instead of dropping it', () => {
  const freezing = {
    ...thermostat,
    attributes: { ...thermostat.attributes, current_temperature: 0 },
  };
  const card = makeCard({
    states: { ...states(), 'climate.example_thermostat': freezing },
    formatEntityState: (entity) => entity.state,
    formatEntityAttributeValue: (entity, attribute) => entity.attributes[attribute],
  });
  assert.equal(rows(card)[0].querySelector('.state').textContent, 'heat · 0');
});

test('falls back to raw attribute values with the configured temperature unit', () => {
  const card = makeCard({
    states: states(),
    config: { unit_system: { temperature: '°C' } },
    formatEntityState: (entity) => entity.state,
  });
  const row = rows(card)[0];
  assert.equal(row.querySelector('.state').textContent, 'heat · 19.5 °C');
  assert.equal(row.querySelector('.climate-target').textContent, '21 °C');
});

test('localizes the climate control labels', () => {
  const card = makeCard({
    states: states(),
    locale: { language: 'el' },
    formatEntityState: (entity) => entity.state,
  });
  const row = rows(card)[0];
  assert.equal(row.querySelector('.climate').getAttribute('aria-label'), 'Θερμοκρασία στόχου');
  assert.equal(
    row.querySelector('.climate-step').getAttribute('aria-label'),
    'Μείωση θερμοκρασίας στόχου για Example thermostat',
  );
});
