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
await import('../src/card.js?sun-theme-behaviour');
console.info = originalInfo;

const { sunPhaseFor, sunPhasePalettes } = await import('../src/sun-theme.js');

const lamp = { entity_id: 'light.example_lamp', state: 'on', attributes: { friendly_name: 'Example lamp' } };
const rooms = [{ id: 'sample-room', label: 'Sample room', entities: ['light.example_lamp'] }];
const base = { type: 'custom:hestia-community', hestia: { version: 2, rooms } };
const sunConfig = { ...base, theme: 'sun' };

function states() {
  return { 'light.example_lamp': lamp };
}

function sun(elevation) {
  return {
    entity_id: 'sun.sun',
    state: elevation > 0 ? 'above_horizon' : 'below_horizon',
    attributes: { elevation },
  };
}

function hassWith(elevation) {
  return { states: { ...states(), 'sun.sun': sun(elevation) } };
}

function makeCard(config, hass = hassWith(30)) {
  const card = document.createElement('hestia-community');
  card.setConfig(config);
  card.hass = hass;
  document.body.append(card);
  return card;
}

const luminance = (hex) => {
  const channels = hex.replace('#', '').match(/../g)
    .map((channel) => parseInt(channel, 16) / 255)
    .map((channel) => (channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
};

const contrast = (foreground, background) => {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((left, right) => right - left);
  return (lighter + 0.05) / (darker + 0.05);
};

test('picks day, dusk and night from the sun elevation', () => {
  assert.equal(sunPhaseFor({ attributes: { elevation: 30 } }), 'day');
  assert.equal(sunPhaseFor({ attributes: { elevation: 6.01 } }), 'day');
  assert.equal(sunPhaseFor({ attributes: { elevation: 6 } }), 'dusk');
  assert.equal(sunPhaseFor({ attributes: { elevation: 0 } }), 'dusk');
  assert.equal(sunPhaseFor({ attributes: { elevation: -6 } }), 'night');
  assert.equal(sunPhaseFor({ attributes: { elevation: -20 } }), 'night');
  assert.equal(sunPhaseFor(undefined), undefined);
  assert.equal(sunPhaseFor({ attributes: {} }), undefined);
  assert.equal(sunPhaseFor({ attributes: { elevation: '30' } }), undefined);
  assert.equal(sunPhaseFor({ attributes: { elevation: Number.NaN } }), undefined);
});

test('keeps WCAG AA contrast in every phase', () => {
  const textPairs = [
    ['text', 'background'],
    ['text', 'surface'],
    ['secondary', 'background'],
    ['secondary', 'surface'],
  ];
  for (const [phase, palette] of Object.entries(sunPhasePalettes)) {
    for (const [foreground, background] of textPairs) {
      assert.ok(
        contrast(palette[foreground], palette[background]) >= 4.5,
        `${phase}: ${foreground} on ${background} is ${contrast(palette[foreground], palette[background]).toFixed(2)}`,
      );
    }
    assert.ok(
      contrast(palette.primary, palette.background) >= 3,
      `${phase}: primary on background is ${contrast(palette.primary, palette.background).toFixed(2)}`,
    );
  }
});

test('applies the day palette while the sun is up', () => {
  const card = makeCard(sunConfig, hassWith(30));
  assert.equal(card.getAttribute('data-hestia-phase'), 'day');
  assert.equal(card.style.getPropertyValue('--primary-text-color'), sunPhasePalettes.day.text);
  assert.equal(card.style.getPropertyValue('--secondary-text-color'), sunPhasePalettes.day.secondary);
  assert.equal(card.style.getPropertyValue('--ha-card-background'), sunPhasePalettes.day.background);
  assert.equal(card.style.getPropertyValue('--card-background-color'), sunPhasePalettes.day.background);
  assert.equal(card.style.getPropertyValue('--secondary-background-color'), sunPhasePalettes.day.surface);
  assert.equal(card.style.getPropertyValue('--primary-color'), sunPhasePalettes.day.primary);
});

test('follows the sun through dusk and night in place', () => {
  const card = makeCard(sunConfig, hassWith(30));
  card.hass = hassWith(0);
  assert.equal(card.getAttribute('data-hestia-phase'), 'dusk');
  assert.equal(card.style.getPropertyValue('--primary-text-color'), sunPhasePalettes.dusk.text);
  assert.equal(card.style.getPropertyValue('--ha-card-background'), sunPhasePalettes.dusk.background);

  card.hass = hassWith(-20);
  assert.equal(card.getAttribute('data-hestia-phase'), 'night');
  assert.equal(card.style.getPropertyValue('--primary-color'), sunPhasePalettes.night.primary);
});

test('leaves the Home Assistant theme alone without the option', () => {
  const card = makeCard(base, hassWith(30));
  assert.equal(card.hasAttribute('data-hestia-phase'), false);
  assert.equal(card.style.getPropertyValue('--primary-text-color'), '');
  assert.equal(card.style.getPropertyValue('--ha-card-background'), '');
});

test('leaves the theme alone when sun.sun is missing or unusable', () => {
  const missing = makeCard(sunConfig, { states: states() });
  assert.equal(missing.hasAttribute('data-hestia-phase'), false);
  assert.equal(missing.style.getPropertyValue('--primary-text-color'), '');

  const unusable = makeCard(sunConfig, {
    states: { ...states(), 'sun.sun': { entity_id: 'sun.sun', state: 'above_horizon', attributes: {} } },
  });
  assert.equal(unusable.hasAttribute('data-hestia-phase'), false);
  assert.equal(unusable.style.getPropertyValue('--primary-color'), '');
});

test('clears the palette when the option is removed', () => {
  const card = makeCard(sunConfig, hassWith(30));
  assert.equal(card.getAttribute('data-hestia-phase'), 'day');
  card.setConfig(base);
  assert.equal(card.hasAttribute('data-hestia-phase'), false);
  assert.equal(card.style.getPropertyValue('--primary-text-color'), '');
  assert.equal(card.style.getPropertyValue('--primary-color'), '');
});
