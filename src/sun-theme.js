// Colours for the optional sun-following theme. Every text pair is checked
// for WCAG AA contrast in the tests, so keep the values in sync with them.
export const sunPhasePalettes = {
  day: {
    background: '#fff8ef',
    text: '#2b2118',
    secondary: '#5f5144',
    surface: '#f6ead9',
    divider: '#e0cfba',
    primary: '#a33d12',
  },
  dusk: {
    background: '#2f2438',
    text: '#fdf1e6',
    secondary: '#e3c9b4',
    surface: '#46324f',
    divider: '#5d4568',
    primary: '#ffb27a',
  },
  night: {
    background: '#0f172a',
    text: '#e8eef7',
    secondary: '#b8c6d9',
    surface: '#1b2740',
    divider: '#2c3d59',
    primary: '#7cc4ff',
  },
};

// Maps Home Assistant theme variables to the palette entries above. Setting
// them on the card host overrides the inherited theme inside the shadow tree.
export const sunThemeVariables = {
  '--primary-text-color': 'text',
  '--secondary-text-color': 'secondary',
  '--card-background-color': 'background',
  '--ha-card-background': 'background',
  '--secondary-background-color': 'surface',
  '--divider-color': 'divider',
  '--primary-color': 'primary',
  '--state-icon-color': 'secondary',
};

export const sunDayThreshold = 6;
export const sunNightThreshold = -6;

// The sun's elevation moves smoothly through the day, so it gives three
// stable phases without timers: warm above 6°, dusk between, deep night below.
// The sky theme also uses these thresholds as its blend anchors.
export function sunPhaseFor(entity) {
  const elevation = entity?.attributes?.elevation;
  if (typeof elevation !== 'number' || !Number.isFinite(elevation)) return undefined;
  if (elevation > sunDayThreshold) return 'day';
  if (elevation > sunNightThreshold) return 'dusk';
  return 'night';
}
