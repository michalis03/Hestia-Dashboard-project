// Mood buttons for the Home tab. Every label, icon, colour and action comes
// from the configuration; nothing here knows a particular mood.
import { h } from './dom.js';
import { localize } from './localize.js';

const moodStyles = `
  .home-moods { display: grid; gap: 8px; padding: 16px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: var(--hestia-radius, var(--ha-card-border-radius, 12px)); background: var(--hestia-surface, transparent); }
  .home-moods[hidden] { display: none; }
  .home-moods h2 { margin: 0; }
  .home-mood-grid { display: flex; flex-wrap: wrap; gap: 8px; }
  .home-mood { display: inline-flex; align-items: center; gap: 8px; padding: 10px 14px; border: 1px solid var(--mood-colour, var(--hestia-border, #ddd)); border-radius: 12px; background: color-mix(in srgb, var(--mood-colour, #03a9f4) 12%, var(--hestia-background, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); font: inherit; cursor: pointer; }
  .home-mood ha-icon { --mdc-icon-size: 20px; color: var(--mood-colour, var(--hestia-accent, #03a9f4)); flex: none; }
  .home-mood:disabled { opacity: 0.5; cursor: default; }
  .home-mood:focus-visible { outline: 2px solid var(--hestia-accent, var(--primary-color, #03a9f4)); outline-offset: 2px; }
`;

/**
 * Build the Home tab's mood buttons. The shell mounts the root and calls
 * `update` on every hass change. A configuration without moods renders nothing.
 */
export function createMoods({ hass, hestia = {} }) {
  let currentHass = hass;
  const moods = Array.isArray(hestia.moods) ? hestia.moods : [];
  const controls = [];

  function serviceParts(mood) {
    return typeof mood.service === 'string' ? mood.service.split('.') : [];
  }

  function runMood(mood) {
    if (mood.confirm === true) {
      const confirm = typeof globalThis.confirm === 'function' ? globalThis.confirm : undefined;
      if (confirm && !confirm(localize(currentHass, 'home.moodConfirm', { name: mood.name }))) {
        return;
      }
    }
    if (mood.script) {
      currentHass?.callService('script', 'turn_on', { entity_id: mood.script })?.catch?.(() => {});
      return;
    }
    const [domain, service] = serviceParts(mood);
    currentHass?.callService(domain, service, {})?.catch?.(() => {});
  }

  const grid = h('div', { class: 'home-mood-grid' });
  for (const mood of moods) {
    const icon = h('ha-icon', { icon: mood.icon, 'aria-hidden': 'true' });
    const button = h(
      'button',
      {
        type: 'button',
        class: 'home-mood',
        style: { '--mood-colour': mood.colour },
        onclick: () => runMood(mood),
      },
      icon,
      h('span', {}, mood.name),
    );
    grid.append(button);
    controls.push({ mood, button });
  }

  const title = h('h2', {}, localize(currentHass, 'home.moodsTitle'));
  const root = h(
    'section',
    { class: 'home-moods', hidden: moods.length === 0 },
    h('style', { text: moodStyles }),
    title,
    grid,
  );

  function update(nextHass) {
    currentHass = nextHass;
    title.textContent = localize(nextHass, 'home.moodsTitle');
    for (const { mood, button } of controls) {
      const scriptEntity = mood.script ? nextHass?.states?.[mood.script] : undefined;
      const [domain, service] = serviceParts(mood);
      // A service that the server no longer offers is as gone as a missing
      // script entity. Without a service list there is nothing to compare.
      const serviceMissing = Boolean(mood.service) && Boolean(nextHass?.services)
        && !nextHass.services?.[domain]?.[service];
      const unavailable = serviceMissing || (Boolean(mood.script)
        && (!scriptEntity || scriptEntity.state === 'unavailable'));
      button.disabled = unavailable;
      if (unavailable) button.title = localize(nextHass, 'card.missingEntity');
      else button.removeAttribute('title');
    }
  }

  update(hass);
  return { root, update };
}
