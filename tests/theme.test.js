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
await import('../src/card.js?theme-behaviour');
console.info = originalInfo;

const {
  devicePalettes,
  palettesForTheme,
  resolveTheme,
  skyPaletteAt,
  skyPalettes,
  skySampleElevations,
  themeFonts,
  themeIds,
  themePalettes,
  themeVariables,
  webFontHref,
} = await import('../src/theme.js');

const lamp = { entity_id: 'light.example_lamp', state: 'on', attributes: { friendly_name: 'Example lamp' } };
const rooms = [{ id: 'sample-room', label: 'Sample room', entities: ['light.example_lamp'] }];

function config(extra = {}) {
  return { type: 'custom:hestia-community', hestia: { version: 3, rooms, ...extra } };
}

function hass(elevation = 30) {
  return {
    states: {
      'light.example_lamp': lamp,
      'sun.sun': { entity_id: 'sun.sun', state: 'above_horizon', attributes: { elevation } },
    },
    locale: { language: 'en' },
    formatEntityState: (entity) => entity.state,
  };
}

function makeCard(extra, nextHass = hass()) {
  const card = document.createElement('hestia-community');
  card.setConfig(config(extra));
  card.hass = nextHass;
  document.body.append(card);
  return card;
}

function variablesOf(card) {
  return Object.fromEntries(Object.keys(themeVariables)
    .map((property) => [property, card.style.getPropertyValue(property)]));
}

function expected(palette) {
  return Object.fromEntries(Object.entries(themeVariables)
    .map(([property, key]) => [property, palette[key]]));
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

test('lists the eight themes in roadmap order', () => {
  assert.deepEqual(themeIds, [
    'sky', 'device', 'daylight', 'dusk', 'midnight', 'aegean', 'olive', 'graphite',
  ]);
});

test('every theme fills the whole variable contract', () => {
  for (const theme of themeIds) {
    const palettes = palettesForTheme(theme);
    assert.ok(palettes.length > 0, `${theme} has palettes`);
    for (const palette of palettes) {
      for (const key of Object.values(themeVariables)) {
        assert.equal(typeof palette[key], 'string', `${theme}: ${key} is a string`);
        assert.ok(palette[key].length > 0, `${theme}: ${key} is set`);
      }
    }
  }
});

test('every palette meets WCAG AA for text and accent pairs', () => {
  const textPairs = [
    ['text', 'background'],
    ['text', 'surface'],
    ['muted', 'background'],
    ['muted', 'surface'],
  ];
  for (const theme of themeIds) {
    for (const palette of palettesForTheme(theme)) {
      for (const [foreground, background] of textPairs) {
        assert.ok(
          contrast(palette[foreground], palette[background]) >= 4.5,
          `${theme}: ${foreground} on ${background} is ${contrast(palette[foreground], palette[background]).toFixed(2)}`,
        );
      }
      assert.ok(contrast(palette.accent, palette.background) >= 3, `${theme}: accent on background`);
      assert.ok(contrast(palette.accentText, palette.accent) >= 4.5, `${theme}: accent text on accent`);
    }
  }
});

test('resolves fixed themes, the sky phases and the device scheme', () => {
  assert.equal(resolveTheme(undefined).id, 'daylight');
  assert.equal(resolveTheme('not-a-theme').id, 'daylight');
  assert.equal(resolveTheme('olive').palette, themePalettes.olive);

  assert.deepEqual(resolveTheme('sky', { sun: { attributes: { elevation: 30 } } }), {
    id: 'sky', phase: 'day', palette: skyPalettes.day,
  });
  assert.equal(resolveTheme('sky', { sun: { attributes: { elevation: 0 } } }).phase, 'dusk');
  assert.equal(resolveTheme('sky', { sun: { attributes: { elevation: -20 } } }).phase, 'night');
  assert.deepEqual(resolveTheme('sky', { sun: { attributes: { elevation: 3 } } }), {
    id: 'sky', phase: 'dusk', palette: skyPaletteAt(3),
  });
  assert.equal(resolveTheme('sky', { sun: undefined }), undefined);
  assert.equal(resolveTheme('sky', { sun: { attributes: { elevation: 'high' } } }), undefined);

  assert.deepEqual(resolveTheme('device', { prefersDark: false }), {
    id: 'device', phase: 'light', palette: devicePalettes.light,
  });
  assert.deepEqual(resolveTheme('device', { prefersDark: true }), {
    id: 'device', phase: 'dark', palette: devicePalettes.dark,
  });
});

test('uses the system stack by default and the web stack only when enabled', () => {
  assert.match(themeFonts(false).body, /system-ui/);
  assert.doesNotMatch(themeFonts(false).body, /Figtree/);
  assert.match(themeFonts(true).body, /Figtree/);
  assert.match(themeFonts(true).display, /Fraunces/);
  assert.match(webFontHref, /^https:\/\/fonts\.googleapis\.com\//);
});

test('applies the warm daylight theme when nothing is configured', () => {
  const card = makeCard();
  assert.equal(card.getAttribute('data-hestia-theme'), 'daylight');
  assert.deepEqual(variablesOf(card), expected(themePalettes.daylight));
  assert.equal(card.style.getPropertyValue('--hestia-radius'), '14px');
  assert.match(card.style.getPropertyValue('--hestia-font-body'), /system-ui/);
});

test('applies each fixed theme to the host variables', () => {
  for (const theme of ['daylight', 'dusk', 'midnight', 'aegean', 'olive', 'graphite']) {
    const card = makeCard({ theme });
    assert.equal(card.getAttribute('data-hestia-theme'), theme);
    assert.deepEqual(variablesOf(card), expected(themePalettes[theme]), theme);
  }
});

test('follows the sun through the three sky palettes', () => {
  const day = makeCard({ theme: 'sky' }, hass(30));
  assert.equal(day.getAttribute('data-hestia-phase'), 'day');
  assert.deepEqual(variablesOf(day), expected(skyPalettes.day));

  const dusk = makeCard({ theme: 'sky' }, hass(0));
  assert.equal(dusk.getAttribute('data-hestia-phase'), 'dusk');
  assert.deepEqual(variablesOf(dusk), expected(skyPalettes.dusk));

  const night = makeCard({ theme: 'sky' }, hass(-20));
  assert.equal(night.getAttribute('data-hestia-phase'), 'night');
  assert.deepEqual(variablesOf(night), expected(skyPalettes.night));
});

test('blends the sky palette between the fixed phases as the sun moves', () => {
  const day = skyPaletteAt(30);
  const dusk = skyPaletteAt(0);
  const night = skyPaletteAt(-20);
  assert.equal(day, skyPalettes.day);
  assert.deepEqual(dusk, skyPalettes.dusk);
  assert.equal(night, skyPalettes.night);

  const morning = skyPaletteAt(3);
  const evening = skyPaletteAt(-3);
  for (const fixed of [day, dusk, night]) {
    assert.notDeepEqual(morning, fixed);
    assert.notDeepEqual(evening, fixed);
  }
  assert.notDeepEqual(morning, evening);

  // Surfaces blend channel by channel; these are the exact midpoints.
  assert.equal(morning.background, '#978e94');
  assert.equal(morning.border, '#9f8a91');
  assert.equal(evening.background, '#1f1e31');
  assert.equal(evening.border, '#454161');

  // Neighbouring samples produce distinct palettes rather than three steps.
  assert.notEqual(skyPaletteAt(4.5).background, morning.background);
  assert.notEqual(skyPaletteAt(1.5).background, dusk.background);
  assert.notEqual(skyPaletteAt(-1.5).background, evening.background);
  assert.equal(palettesForTheme('sky').length, skySampleElevations.length);

  assert.equal(skyPaletteAt(90), skyPalettes.day);
  assert.equal(skyPaletteAt(-90), skyPalettes.night);
  assert.equal(skyPaletteAt(Number.NaN), undefined);
});

test('keeps the legacy sun option working through the sky theme', () => {
  const card = document.createElement('hestia-community');
  card.setConfig({ type: 'custom:hestia-community', theme: 'sun', hestia: { version: 2, rooms } });
  card.hass = hass(30);
  document.body.append(card);
  assert.equal(card.getAttribute('data-hestia-phase'), 'day');
  assert.equal(card.getAttribute('data-hestia-theme'), 'sky');
  assert.equal(card.style.getPropertyValue('--primary-color'), '#a33d12');
  assert.deepEqual(variablesOf(card), expected(skyPalettes.day));
});

test('updates the sky palette in place without rebuilding the view', () => {
  const card = makeCard({ theme: 'sky' }, hass(30));
  const app = card.shadowRoot.querySelector('.app');
  const rail = card.shadowRoot.querySelector('.rail');
  card.hass = hass(3);
  assert.equal(card.shadowRoot.querySelector('.app'), app);
  assert.equal(card.shadowRoot.querySelector('.rail'), rail);
  assert.deepEqual(variablesOf(card), expected(skyPaletteAt(3)));
  card.hass = hass(0);
  assert.equal(card.shadowRoot.querySelector('.app'), app);
  assert.equal(card.shadowRoot.querySelector('.rail'), rail);
  assert.deepEqual(variablesOf(card), expected(skyPalettes.dusk));
});

test('leaves the Home Assistant theme alone when the sky cannot be read', () => {
  const card = makeCard({ theme: 'sky' }, { states: { 'light.example_lamp': lamp } });
  assert.equal(card.hasAttribute('data-hestia-theme'), false);
  assert.equal(card.hasAttribute('data-hestia-phase'), false);
  for (const property of Object.keys(themeVariables)) {
    assert.equal(card.style.getPropertyValue(property), '', property);
  }
  assert.equal(card.style.getPropertyValue('--primary-color'), '');
});

test('follows the device colour scheme and reacts to a change', () => {
  const listeners = [];
  let dark = false;
  const original = window.matchMedia;
  window.matchMedia = (query) => {
    if (query === '(prefers-color-scheme: dark)') {
      return {
        get matches() { return dark; },
        addEventListener: (type, listener) => listeners.push({ type, listener }),
        removeEventListener: () => {},
      };
    }
    return { matches: false, addEventListener: () => {}, removeEventListener: () => {} };
  };
  try {
    const card = makeCard({ theme: 'device' });
    assert.equal(card.getAttribute('data-hestia-theme'), 'device');
    assert.deepEqual(variablesOf(card), expected(devicePalettes.light));
    assert.equal(listeners.length, 1);
    assert.equal(listeners[0].type, 'change');
    const app = card.shadowRoot.querySelector('.app');

    dark = true;
    listeners[0].listener({ matches: true });
    assert.deepEqual(variablesOf(card), expected(devicePalettes.dark));
    assert.equal(card.shadowRoot.querySelector('.app'), app);

    card.setConfig(config());
    assert.equal(card.getAttribute('data-hestia-theme'), 'daylight');
  } finally {
    window.matchMedia = original;
  }
});

test('adds the font stylesheet only when web fonts are enabled', () => {
  const card = makeCard({ webFonts: true });
  const link = card.shadowRoot.querySelector('link[rel="stylesheet"]');
  assert.ok(link, 'font stylesheet is added');
  assert.equal(link.getAttribute('href'), webFontHref);
  assert.match(card.style.getPropertyValue('--hestia-font-body'), /Figtree/);
  assert.match(card.style.getPropertyValue('--hestia-font-display'), /Fraunces/);

  card.hass = hass(0);
  assert.equal(card.shadowRoot.querySelectorAll('link').length, 1);

  card.setConfig(config({ webFonts: false }));
  assert.equal(card.shadowRoot.querySelector('link'), null);
  assert.match(card.style.getPropertyValue('--hestia-font-body'), /system-ui/);
});

test('makes no external request with the default font setting', () => {
  const card = makeCard();
  assert.equal(card.shadowRoot.querySelector('link'), null);
  for (const node of card.shadowRoot.querySelectorAll('[href], [src]')) {
    assert.doesNotMatch(node.getAttribute('href') ?? node.getAttribute('src') ?? '', /^https?:/);
  }
});
