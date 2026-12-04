// The Home tab announcement phrases. Both the target and every phrase come
// from the configuration; an unconfigured block renders nothing.
import { h } from './dom.js';
import { localize } from './localize.js';

const announceStyles = `
  .home-announcements { display: grid; gap: 8px; padding: 16px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: var(--hestia-radius, var(--ha-card-border-radius, 12px)); background: var(--hestia-surface, transparent); }
  .home-announcements[hidden] { display: none; }
  .home-announcements h2 { margin: 0; }
  .home-announcement-list { display: flex; flex-wrap: wrap; gap: 8px; }
  .home-announcement { padding: 8px 12px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 999px; background: var(--hestia-background, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); font: inherit; cursor: pointer; }
  .home-announcement:focus-visible { outline: 2px solid var(--hestia-accent, var(--primary-color, #03a9f4)); outline-offset: 2px; }
`;

/**
 * Build the optional announcement phrase buttons. `announcements` is
 * `{ target, phrases }`; with either part missing the block is hidden.
 */
export function createAnnouncements({ hass, hestia = {} }) {
  let currentHass = hass;
  const target = typeof hestia.announcements?.target === 'string'
    ? hestia.announcements.target.trim()
    : '';
  const phrases = Array.isArray(hestia.announcements?.phrases)
    ? hestia.announcements.phrases.filter((phrase) => typeof phrase === 'string' && phrase.trim())
    : [];

  function send(phrase) {
    if (!target) return;
    const separator = target.indexOf('.');
    const domain = separator === -1 ? 'notify' : target.slice(0, separator);
    const service = separator === -1 ? target : target.slice(separator + 1);
    currentHass?.callService?.(domain, service, { message: phrase });
  }

  const buttons = h('div', { class: 'home-announcement-list' });
  for (const phrase of phrases) {
    buttons.append(h('button', {
      type: 'button',
      class: 'home-announcement',
      onclick: () => send(phrase),
    }, phrase));
  }

  const title = h('h2', {}, localize(currentHass, 'home.announcementsTitle'));
  const root = h(
    'section',
    { class: 'home-announcements', hidden: !target || phrases.length === 0 },
    h('style', { text: announceStyles }),
    title,
    buttons,
  );

  function update(nextHass) {
    currentHass = nextHass;
    title.textContent = localize(nextHass, 'home.announcementsTitle');
  }

  update(hass);
  return { root, update };
}
