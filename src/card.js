import { cardType, validateConfig } from './config.js';
import { HestiaEditor } from './editor.js';

const tag = 'hestia-community';
const editorTag = 'hestia-community-editor';
// Replaced at build time by the package.json version, see rollup.config.js.
const version = '__HESTIA_VERSION__';

function element(tagName, text) {
  const node = document.createElement(tagName);
  node.textContent = text;
  return node;
}

function emptyState() {
  const empty = document.createElement('div');
  empty.className = 'empty';
  const icon = document.createElement('ha-icon');
  icon.setAttribute('icon', 'mdi:home-outline');
  icon.setAttribute('aria-hidden', 'true');
  empty.append(
    icon,
    element('h2', 'No rooms configured'),
    element('p', 'Open the card editor to discover your devices and create rooms.'),
  );
  return empty;
}

class HestiaCard extends HTMLElement {
  #rooms;
  #hass;
  #states = new Map();

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  static getStubConfig() {
    return { type: cardType };
  }

  static getConfigElement() {
    return document.createElement(editorTag);
  }

  getCardSize() {
    return Math.max(2, this.#rooms?.length ?? 0);
  }

  setConfig(config) {
    this.#rooms = config.hestia === undefined ? undefined : validateConfig(config.hestia).rooms;
    this.#render();
  }

  set hass(hass) {
    this.#hass = hass;
    this.#updateStates();
  }

  #updateStates() {
    for (const [id, { label, state, icon }] of this.#states) {
      const entity = this.#hass?.states?.[id];
      const name = entity?.attributes?.friendly_name ?? id;
      const value = this.#formatState(entity) ?? 'Missing entity';
      if (label.textContent !== name) label.textContent = name;
      if (label.title !== name) label.title = name;
      if (state.textContent !== value) state.textContent = value;
      icon.hidden = !entity;
      if (entity) {
        icon.hass = this.#hass;
        icon.stateObj = entity;
      }
    }
  }

  #formatState(entity) {
    if (!entity) return undefined;
    return typeof this.#hass?.formatEntityState === 'function'
      ? this.#hass.formatEntityState(entity)
      : entity.state;
  }

  #moreInfo(entityId) {
    this.dispatchEvent(new CustomEvent('hass-more-info', {
      detail: { entityId },
      bubbles: true,
      composed: true,
    }));
  }

  #render() {
    this.#states.clear();
    const style = element('style', `
      :host { display: block; color: var(--primary-text-color, #212121); }
      ha-card {
        padding: 24px;
        background: var(--ha-card-background, var(--card-background-color));
        border-radius: var(--ha-card-border-radius, 12px);
      }
      h1 { margin: 0 0 18px; font-size: 1.4rem; font-weight: 500; }
      h2 { margin: 0 0 12px; font-size: 1rem; font-weight: 500; }
      .rooms { display: grid; grid-template-columns: 1fr; gap: 12px; }
      @media (min-width: 600px) {
        .rooms { grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
      }
      section { padding: 16px; border: 1px solid var(--divider-color, #ddd); border-radius: var(--ha-card-border-radius, 12px); }
      dl { margin: 0; }
      .row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; padding-block: 5px; border-radius: 6px; cursor: pointer; }
      .row:hover { background: var(--secondary-background-color, #f5f5f5); }
      .row:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: 2px; }
      .row ha-state-icon { --mdc-icon-size: 20px; color: var(--state-icon-color, var(--primary-text-color, #333)); }
      .row ha-state-icon[hidden] { display: none; }
      dt, dd { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
      dd { margin: 0; color: var(--secondary-text-color, #555); }
      .empty { display: grid; justify-items: center; gap: 8px; padding: 32px 16px; text-align: center; }
      .empty ha-icon { --mdc-icon-size: 40px; color: var(--secondary-text-color, #555); }
      .empty h2 { margin: 0; }
      .empty p { margin: 0; max-width: 32ch; color: var(--secondary-text-color, #555); }
    `);
    const card = document.createElement('ha-card');
    card.append(element('h1', 'Hestia Community Edition'));
    if (!this.#rooms?.length) {
      card.append(emptyState());
    } else {
      const rooms = document.createElement('div');
      rooms.className = 'rooms';
      for (const room of this.#rooms) {
        const section = document.createElement('section');
        const entries = document.createElement('dl');
        section.append(element('h2', room.label), entries);
        for (const id of room.entities) {
          const row = document.createElement('div');
          row.className = 'row';
          row.setAttribute('role', 'button');
          row.setAttribute('tabindex', '0');
          const icon = document.createElement('ha-state-icon');
          icon.setAttribute('aria-hidden', 'true');
          const label = element('dt', id);
          const state = element('dd', 'Waiting for state');
          row.append(icon, label, state);
          row.addEventListener('click', () => this.#moreInfo(id));
          row.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              this.#moreInfo(id);
            }
          });
          entries.append(row);
          this.#states.set(id, { label, state, icon });
        }
        rooms.append(section);
      }
      card.append(rooms);
    }
    this.shadowRoot.replaceChildren(style, card);
    this.#updateStates();
  }
}

console.info(
  `%c Hestia Community Edition %c v${version} `,
  'background:#4c8bf5;color:#fff;font-weight:bold;border-radius:3px 0 0 3px;padding:2px 6px',
  'background:#2c2c2c;color:#fff;border-radius:0 3px 3px 0;padding:2px 6px',
);

if (!customElements.get(editorTag)) customElements.define(editorTag, HestiaEditor);
if (!customElements.get(tag)) {
  customElements.define(tag, HestiaCard);
  window.customCards ??= [];
  window.customCards.push({
    type: tag,
    name: 'Hestia Community Edition',
    description: 'Discover devices and organize them by room.',
    preview: true,
  });
}
