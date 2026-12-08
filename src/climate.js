// The Climate tab: one card per climate entity, with the target temperature
// controls the old room list used, the HVAC mode the entity reports, and a
// short factual comfort line. Nothing here controls anything beyond the
// entity's own services.
import { h } from './dom.js';
import { localize } from './localize.js';

const coolBelow = 18;
const warmAbove = 25;
const humidityLow = 30;
const humidityHigh = 60;

const climateStyles = `
  .climate-tab { display: grid; gap: 12px; }
  .climate-tab h2 { margin: 0; }
  .climate-empty { margin: 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
  .climate-empty[hidden] { display: none; }
  .climate-list { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); margin: 0; padding: 0; list-style: none; }
  .climate-card { display: grid; gap: 8px; padding: 14px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: var(--hestia-radius, var(--ha-card-border-radius, 12px)); background: var(--hestia-surface, var(--secondary-background-color, #f5f5f5)); color: var(--hestia-text, var(--primary-text-color, #212121)); }
  .climate-card[hidden] { display: none; }
  .climate-card h3 { margin: 0; font-size: 1rem; }
  .climate-state { margin: 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
  .climate-controls { display: flex; align-items: center; gap: 8px; }
  .climate-step { width: 30px; height: 30px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 50%; background: var(--hestia-background, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); font: inherit; line-height: 1; cursor: pointer; }
  .climate-step:disabled { cursor: default; opacity: 0.5; }
  .climate-step:focus-visible, .climate-mode:focus-visible { outline: 2px solid var(--hestia-accent, var(--primary-color, #03a9f4)); outline-offset: 2px; }
  .climate-target { min-width: 3.5em; text-align: center; font-variant-numeric: tabular-nums; }
  .climate-mode { padding: 4px 6px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 6px; background: var(--hestia-background, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); font: inherit; }
  .climate-advice { margin: 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
  .climate-advice[hidden] { display: none; }
`;

function formatAttribute(hass, entity, attribute) {
  const value = entity?.attributes?.[attribute];
  if (value === undefined || value === null) return undefined;
  if (typeof hass?.formatEntityAttributeValue === 'function') {
    return hass.formatEntityAttributeValue(entity, attribute);
  }
  const unit = hass?.config?.unit_system?.temperature;
  return unit ? `${value} ${unit}` : String(value);
}

// A plain sentence from the readings the entity exposes. No advice is invented
// when there is no current temperature, and nothing here claims to act.
function comfortText(hass, entity) {
  const temperature = entity?.attributes?.current_temperature;
  if (temperature === undefined || temperature === null) return '';
  let text = temperature < coolBelow
    ? localize(hass, 'climate.cool')
    : temperature > warmAbove
      ? localize(hass, 'climate.warm')
      : localize(hass, 'climate.comfortable');
  const humidity = entity?.attributes?.current_humidity;
  if (humidity !== undefined && humidity !== null) {
    if (humidity > humidityHigh) text = `${text} ${localize(hass, 'climate.humidityHigh')}`;
    else if (humidity < humidityLow) text = `${text} ${localize(hass, 'climate.humidityLow')}`;
  }
  return text;
}

function climateCard(hass, id) {
  const name = h('h3', { class: 'climate-name' });
  const state = h('p', { class: 'climate-state' });
  const decrease = h('button', { type: 'button', class: 'climate-step' }, '−');
  const target = h('span', { class: 'climate-target' });
  const increase = h('button', { type: 'button', class: 'climate-step' }, '+');
  const controls = h('div', { class: 'climate-controls' }, decrease, target, increase);
  const mode = h('select', { class: 'climate-mode' });
  const advice = h('p', { class: 'climate-advice', hidden: true });
  const root = h(
    'li',
    {},
    h('section', { class: 'climate-card' }, name, state, controls, mode, advice),
  );
  const card = root.querySelector('.climate-card');

  function setTarget(direction) {
    const entity = currentHass?.states?.[id];
    const value = entity?.attributes?.temperature;
    if (value === undefined || value === null) return;
    const step = entity.attributes?.target_temp_step > 0 ? entity.attributes.target_temp_step : 0.5;
    let next = value + direction * step;
    if (entity.attributes?.min_temp !== undefined) next = Math.max(next, entity.attributes.min_temp);
    if (entity.attributes?.max_temp !== undefined) next = Math.min(next, entity.attributes.max_temp);
    currentHass.callService('climate', 'set_temperature', {
      entity_id: id,
      temperature: Math.round(next * 100) / 100,
    });
  }
  decrease.addEventListener('click', () => setTarget(-1));
  increase.addEventListener('click', () => setTarget(1));
  mode.addEventListener('change', () => {
    currentHass.callService('climate', 'set_hvac_mode', {
      entity_id: id,
      hvac_mode: mode.value,
    });
  });

  let currentHass;
  function update(nextHass) {
    currentHass = nextHass;
    const entity = nextHass?.states?.[id];
    card.hidden = !entity;
    if (!entity) return;
    const label = entity.attributes?.friendly_name ?? id;
    name.textContent = label;
    state.textContent = localize(nextHass, 'card.climateState', {
      mode: entity.state,
      current: formatAttribute(nextHass, entity, 'current_temperature') ?? '—',
    });
    target.textContent = formatAttribute(nextHass, entity, 'temperature') ?? '—';

    const unavailable = entity.state === 'unavailable';
    const value = entity.attributes?.temperature;
    const min = entity.attributes?.min_temp;
    const max = entity.attributes?.max_temp;
    decrease.disabled = unavailable || value === undefined || (min !== undefined && value <= min);
    increase.disabled = unavailable || value === undefined || (max !== undefined && value >= max);
    decrease.setAttribute('aria-label', localize(nextHass, 'card.decreaseTarget', { name: label }));
    increase.setAttribute('aria-label', localize(nextHass, 'card.increaseTarget', { name: label }));

    const modes = Array.isArray(entity.attributes?.hvac_modes) ? entity.attributes.hvac_modes : [];
    mode.hidden = modes.length === 0;
    mode.setAttribute('aria-label', localize(nextHass, 'climate.mode'));
    const signature = modes.join(' ');
    if (mode.dataset.options !== signature) {
      mode.replaceChildren(...modes.map((entry) => {
        const option = h('option', { value: entry }, entry);
        return option;
      }));
      mode.dataset.options = signature;
    }
    if (modes.includes(entity.state)) mode.value = entity.state;

    const comfort = comfortText(nextHass, entity);
    advice.hidden = !comfort;
    advice.textContent = comfort;
  }

  return { root, update };
}

/** Build the Climate tab. Every climate entity in the home gets a card. */
export function createClimateTab({ hass } = {}) {
  const heading = h('h2');
  const list = h('ul', { class: 'climate-list' });
  const empty = h('p', { class: 'climate-empty' });
  const root = h('section', { class: 'climate-tab' }, h('style', { text: climateStyles }), heading, list, empty);
  const cards = new Map();
  let currentHass = hass;

  function update(nextHass) {
    currentHass = nextHass;
    heading.textContent = localize(nextHass, 'shell.tabClimate');
    const ids = Object.keys(nextHass?.states ?? {})
      .filter((id) => id.split('.')[0] === 'climate')
      .sort();
    for (const [id, card] of cards) {
      if (!ids.includes(id)) {
        card.root.remove();
        cards.delete(id);
      }
    }
    for (const id of ids) {
      let card = cards.get(id);
      if (!card) {
        card = climateCard(nextHass, id);
        cards.set(id, card);
        list.append(card.root);
      }
      card.update(nextHass);
    }
    empty.hidden = ids.length > 0;
    empty.textContent = ids.length ? '' : localize(nextHass, 'climate.empty');
    list.hidden = ids.length === 0;
  }

  update(hass);
  return { root, update };
}
