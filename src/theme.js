// The eight Hestia themes. Every theme fills the same variable contract, so a
// component never needs to know which theme is active; the card copies these
// values onto the host element as CSS custom properties.
import { sunDayThreshold, sunNightThreshold, sunPhaseFor, sunPhasePalettes } from './sun-theme.js';

export const themeIds = [
  'sky',
  'device',
  'daylight',
  'dusk',
  'midnight',
  'aegean',
  'olive',
  'graphite',
];

const shadow = (rgb) => `0 1px 2px rgba(${rgb}, 0.08), 0 14px 30px rgba(${rgb}, 0.10)`;

function fromSun(palette, accentText, rgb) {
  return {
    background: palette.background,
    surface: palette.surface,
    text: palette.text,
    muted: palette.secondary,
    accent: palette.primary,
    accentText,
    border: palette.divider,
    shadow: shadow(rgb),
  };
}

export const skyPalettes = {
  day: fromSun(sunPhasePalettes.day, '#fff8ef', '43, 33, 24'),
  dusk: fromSun(sunPhasePalettes.dusk, '#2f2438', '15, 23, 42'),
  night: fromSun(sunPhasePalettes.night, '#0f172a', '15, 23, 42'),
};

const daylight = {
  background: '#fff8ef',
  surface: '#f6ead9',
  text: '#2b2118',
  muted: '#5f5144',
  accent: '#a33d12',
  accentText: '#fff8ef',
  border: '#e0cfba',
  shadow: shadow('43, 33, 24'),
};

const midnight = skyPalettes.night;

const aegean = {
  background: '#f1f7fa',
  surface: '#e2eff5',
  text: '#0f2a38',
  muted: '#4a6577',
  accent: '#0b6e99',
  accentText: '#ffffff',
  border: '#c5dce7',
  shadow: shadow('15, 42, 56'),
};

const olive = {
  background: '#f7f6ec',
  surface: '#ebe9d7',
  text: '#232817',
  muted: '#59603f',
  accent: '#5c6b2f',
  accentText: '#ffffff',
  border: '#d5d2b7',
  shadow: shadow('35, 40, 23'),
};

const graphite = {
  background: '#1b1b1d',
  surface: '#29292c',
  text: '#f2f2f4',
  muted: '#bcbcc4',
  accent: '#d9a86c',
  accentText: '#1b1b1d',
  border: '#3c3c41',
  shadow: shadow('0, 0, 0'),
};

export const devicePalettes = { light: daylight, dark: midnight };

const hexPattern = /^#[0-9a-f]{6}$/i;

function blendHex(left, right, amount) {
  const from = left.replace('#', '').match(/../g).map((channel) => parseInt(channel, 16));
  const to = right.replace('#', '').match(/../g).map((channel) => parseInt(channel, 16));
  const value = from.map((channel, index) => Math.round(channel + (to[index] - channel) * amount)
    .toString(16)
    .padStart(2, '0'));
  return `#${value.join('')}`;
}

// Palettes are hex colours, except the shadow, which is an rgba() string.
// Blend hex colours channel by channel and any other string number by number,
// so the shadow's colour follows the same interpolation.
function blendValue(left, right, amount) {
  if (amount <= 0) return left;
  if (amount >= 1) return right;
  if (left === right) return left;
  if (hexPattern.test(left) && hexPattern.test(right)) return blendHex(left, right, amount);
  const numberPattern = /\d+(?:\.\d+)?/g;
  const leftNumbers = left.match(numberPattern);
  const rightNumbers = right.match(numberPattern);
  if (leftNumbers && rightNumbers && leftNumbers.length === rightNumbers.length) {
    let index = 0;
    return left.replace(numberPattern, () => {
      const decimals = Math.max(
        (leftNumbers[index].split('.')[1] ?? '').length,
        (rightNumbers[index].split('.')[1] ?? '').length,
      );
      const value = Number(leftNumbers[index])
        + (Number(rightNumbers[index]) - Number(leftNumbers[index])) * amount;
      index += 1;
      return value.toFixed(decimals);
    });
  }
  return amount < 0.5 ? left : right;
}

function relativeLuminance(hex) {
  const channels = hex.replace('#', '').match(/../g)
    .map((channel) => parseInt(channel, 16) / 255)
    .map((channel) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

function contrastRatio(first, second) {
  const [lighter, darker] = [relativeLuminance(first), relativeLuminance(second)]
    .sort((left, right) => right - left);
  return (lighter + 0.05) / (darker + 0.05);
}

// A literal blend of two palettes can pass through a mid-tone background where
// neither anchor's text colour reaches WCAG AA. Move the foreground towards
// black or white just far enough to restore the required ratio.
function ensureContrast(foreground, background, ratio) {
  if (contrastRatio(foreground, background) >= ratio) return foreground;
  const target = contrastRatio('#ffffff', background) >= contrastRatio('#000000', background)
    ? '#ffffff'
    : '#000000';
  let low = 0;
  let high = 1;
  for (let step = 0; step < 12; step += 1) {
    const middle = (low + high) / 2;
    if (contrastRatio(blendHex(foreground, target, middle), background) >= ratio) high = middle;
    else low = middle;
  }
  return blendHex(foreground, target, high);
}

function blendSkyPalette(left, right, amount) {
  const palette = {};
  for (const key of Object.keys(left)) palette[key] = blendValue(left[key], right[key], amount);
  palette.text = ensureContrast(palette.text, palette.background, 4.5);
  palette.text = ensureContrast(palette.text, palette.surface, 4.5);
  palette.muted = ensureContrast(palette.muted, palette.background, 4.5);
  palette.muted = ensureContrast(palette.muted, palette.surface, 4.5);
  palette.accent = ensureContrast(palette.accent, palette.background, 3);
  palette.accentText = ensureContrast(palette.accentText, palette.accent, 4.5);
  return palette;
}

/**
 * The sky palette for an elevation. Above the day threshold it is the warm day
 * palette, and below the night threshold the deep night palette. In between it
 * blends day→dusk above the horizon and dusk→night below it, using the same
 * thresholds as `sunPhaseFor`, so the palette moves continuously with the sun.
 */
export function skyPaletteAt(elevation) {
  if (typeof elevation !== 'number' || !Number.isFinite(elevation)) return undefined;
  if (elevation > sunDayThreshold) return skyPalettes.day;
  if (elevation >= 0) {
    return blendSkyPalette(skyPalettes.day, skyPalettes.dusk, (sunDayThreshold - elevation) / sunDayThreshold);
  }
  if (elevation > sunNightThreshold) {
    return blendSkyPalette(skyPalettes.dusk, skyPalettes.night, elevation / sunNightThreshold);
  }
  return skyPalettes.night;
}

export const skySampleElevations = [6, 4.5, 3, 1.5, 0, -1.5, -3, -4.5, -6];

export const themePalettes = {
  daylight,
  dusk: skyPalettes.dusk,
  midnight,
  aegean,
  olive,
  graphite,
};

// The variable contract. Each palette entry is copied to the matching custom
// property; tests assert every theme fills every one of these.
export const themeVariables = {
  '--hestia-background': 'background',
  '--hestia-surface': 'surface',
  '--hestia-text': 'text',
  '--hestia-muted': 'muted',
  '--hestia-accent': 'accent',
  '--hestia-accent-text': 'accentText',
  '--hestia-border': 'border',
  '--hestia-shadow': 'shadow',
};

export const themeRadius = '14px';

const systemFonts = {
  body: "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
  display: "ui-serif, Georgia, 'Times New Roman', serif",
};

const webFonts = {
  body: "'Figtree', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  display: "'Fraunces', ui-serif, Georgia, serif",
};

// Only fetched when the configuration opts in; with the setting off the card
// must make no external request at all.
export const webFontHref = 'https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600&family=Fraunces:opsz,wght@9..144,400;9..144,500&display=swap';

export function themeFonts(enabled) {
  return enabled ? webFonts : systemFonts;
}

/**
 * Resolve the configured theme to a palette. `sky` needs a usable sun.sun and
 * returns undefined without one, so the card keeps the Home Assistant theme;
 * `device` follows the light or dark preference; an unknown or absent id falls
 * back to the warm default.
 */
export function resolveTheme(theme, { sun, prefersDark = false } = {}) {
  const id = themeIds.includes(theme) ? theme : 'daylight';
  if (id === 'sky') {
    const phase = sunPhaseFor(sun);
    const palette = skyPaletteAt(sun?.attributes?.elevation);
    return phase && palette ? { id, phase, palette } : undefined;
  }
  if (id === 'device') {
    const phase = prefersDark ? 'dark' : 'light';
    return { id, phase, palette: devicePalettes[phase] };
  }
  return { id, phase: 'fixed', palette: themePalettes[id] };
}

/** Every palette a theme can produce, for contract and contrast tests. */
export function palettesForTheme(theme) {
  if (theme === 'sky') return skySampleElevations.map((elevation) => skyPaletteAt(elevation));
  if (theme === 'device') return Object.values(devicePalettes);
  return [themePalettes[theme] ?? daylight];
}
