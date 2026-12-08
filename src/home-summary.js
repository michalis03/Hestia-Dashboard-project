// The Home tab's day summary and "Needs you" list. Discovery supplies the
// problems; an optional watch list narrows them. Nothing is hard-coded.
import { h } from './dom.js';
import { localize } from './localize.js';

// Battery level, as a percentage, at or below which a battery is reported.
// Home Assistant does not expose a per-entity threshold, so this is the one
// design constant here; everything else comes from discovery.
const lowBatteryLevel = 20;

const doorClasses = new Set(['door', 'garage_door', 'opening', 'window']);
const kindOrder = ['lowBattery', 'unavailable', 'update', 'connectivity', 'open'];
const kindKeys = {
  lowBattery: 'home.lowBattery',
  unavailable: 'home.unavailable',
  update: 'home.update',
  connectivity: 'home.connectivity',
  open: 'home.open',
};
const kindLabels = {
  lowBattery: 'home.kind.lowBattery',
  unavailable: 'home.kind.unavailable',
  update: 'home.kind.update',
  connectivity: 'home.kind.connectivity',
  open: 'home.kind.open',
};
// The list is a summary, not a report: beyond this many grouped rows the rest
// are counted in one "+N more" line so the section stays readable.
const maxRows = 5;

const homeStyles = `
  .home-hero { display: grid; gap: 6px; padding: 16px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: var(--hestia-radius, var(--ha-card-border-radius, 12px)); background: var(--hestia-surface, var(--secondary-background-color, #f5f5f5)); }
  .home-hero h2 { margin: 0; }
  .home-date { margin: 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
  .home-chips { display: flex; flex-wrap: wrap; gap: 6px; }
  .home-weather, .home-inside { display: inline-flex; align-items: center; gap: 4px; padding: 2px 10px; border-radius: 999px; background: var(--hestia-background, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); font-size: 0.85rem; }
  .home-weather[hidden], .home-inside[hidden] { display: none; }
  .home-needs { display: grid; gap: 8px; padding: 16px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: var(--hestia-radius, var(--ha-card-border-radius, 12px)); background: var(--hestia-surface, transparent); }
  .home-needs h2 { margin: 0; }
  .home-needs-list { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
  .home-needs-list[hidden] { display: none; }
  .home-needs-row { display: flex; width: 100%; gap: 8px; align-items: center; padding: 8px 10px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 8px; background: var(--hestia-background, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); font: inherit; text-align: start; cursor: pointer; }
  .home-needs-row:hover { background: var(--hestia-surface, var(--secondary-background-color, #f5f5f5)); }
  .home-needs-row:focus-visible { outline: 2px solid var(--hestia-accent, var(--primary-color, #03a9f4)); outline-offset: 2px; }
  .home-needs-icon { --mdc-icon-size: 18px; color: var(--hestia-accent, var(--primary-color, #03a9f4)); flex: none; }
  .home-needs-empty { margin: 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
  .home-needs-empty[hidden] { display: none; }
  .home-needs-more { padding: 2px 10px; color: var(--hestia-muted, var(--secondary-text-color, #555)); font-size: 0.85rem; }
`;

function formattedState(hass, entity) {
  if (!entity) return undefined;
  return typeof hass?.formatEntityState === 'function'
    ? hass.formatEntityState(entity)
    : entity.state;
}

function greetingName(hass, hestia) {
  const user = hass?.user?.name;
  const mapping = hestia?.presence;
  if (user && mapping && mapping.user === user) {
    const person = hass?.states?.[mapping.person];
    if (person && person.state !== 'unavailable' && person.state !== 'unknown') {
      const name = person.attributes?.friendly_name;
      if (name) return name;
    }
  }
  return user;
}

function insideTemperature(hass, rooms) {
  for (const room of rooms ?? []) {
    for (const id of room.entities ?? []) {
      const entity = hass?.states?.[id];
      if (entity?.attributes?.device_class === 'temperature') return entity;
    }
  }
  return undefined;
}

function formattedTemperature(hass, entity, attribute) {
  const value = entity?.attributes?.[attribute];
  if (value === undefined || value === null) return undefined;
  if (typeof hass?.formatEntityAttributeValue === 'function') {
    return hass.formatEntityAttributeValue(entity, attribute);
  }
  const unit = hass?.config?.unit_system?.temperature;
  return unit ? `${value} ${unit}` : String(value);
}

function batteryProblem(entity) {
  const attributes = entity?.attributes ?? {};
  if (typeof attributes.battery_level === 'number') {
    return attributes.battery_level <= lowBatteryLevel;
  }
  if (attributes.device_class === 'battery') {
    const level = Number(entity.state);
    return Number.isFinite(level) && level <= lowBatteryLevel;
  }
  return false;
}

function problemKind(id, entity) {
  const domain = id.split('.')[0];
  if (domain === 'update' && entity.state === 'on') return 'update';
  if (entity.state === 'unavailable') return 'unavailable';
  if (batteryProblem(entity)) return 'lowBattery';
  if (entity.attributes?.device_class === 'connectivity' && entity.state === 'off') return 'connectivity';
  if (doorClasses.has(entity.attributes?.device_class) && entity.state === 'on') return 'open';
  return undefined;
}

function isVisible(hass, id) {
  const entry = hass?.entities?.[id];
  return !(entry?.hidden || entry?.hidden_by || entry?.disabled_by);
}

// Diagnostic and config entities are integration plumbing, and the Home tab
// speaks about rooms, so an entity outside every configured room is editor
// material rather than a home alert.
function isRoomEntity(hestia) {
  const ids = new Set();
  for (const room of hestia?.rooms ?? []) {
    for (const id of room.entities ?? []) ids.add(id);
  }
  return ids;
}

function deviceFor(hass, id) {
  const deviceId = hass?.entities?.[id]?.device_id;
  if (!deviceId) return undefined;
  const device = hass?.devices?.[deviceId];
  return { id: deviceId, name: device?.name_by_user || device?.name };
}

/** Grouped problems for the Home tab, narrowed by the watch list and rooms. */
export function collectProblems(hass, hestia) {
  const watch = Array.isArray(hestia?.watchList) && hestia.watchList.length
    ? new Set(hestia.watchList)
    : undefined;
  const roomEntities = isRoomEntity(hestia);
  const groups = new Map();
  for (const [id, entity] of Object.entries(hass?.states ?? {})) {
    if (watch && !watch.has(id)) continue;
    if (!isVisible(hass, id)) continue;
    if (!roomEntities.has(id)) continue;
    if (hass?.entities?.[id]?.entity_category) continue;
    const kind = problemKind(id, entity);
    if (!kind) continue;
    const device = deviceFor(hass, id);
    const key = device ? `device:${device.id}` : `entity:${id}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        id,
        ids: [],
        name: device?.name ?? entity.attributes?.friendly_name ?? id,
        kind,
        kinds: [],
        order: kindOrder.indexOf(kind),
      };
      groups.set(key, group);
    }
    group.ids.push(id);
    if (!group.kinds.includes(kind)) group.kinds.push(kind);
    const order = kindOrder.indexOf(kind);
    if (order < group.order) {
      group.order = order;
      group.kind = kind;
    }
  }
  for (const group of groups.values()) {
    group.kinds.sort((left, right) => kindOrder.indexOf(left) - kindOrder.indexOf(right));
  }
  const rows = [...groups.values()];
  rows.sort((left, right) => {
    const byKind = left.order - right.order;
    return byKind !== 0 ? byKind : left.name.localeCompare(right.name);
  });
  return rows;
}

/**
 * Build the Home tab's compact day summary and "Needs you" list. The shell
 * mounts the root and calls `update` on every hass change.
 */
export function createHomeSummary({ hass, hestia = {} }) {
  let currentHass = hass;

  const greeting = h('h2', { class: 'home-greeting' });
  const date = h('p', { class: 'home-date' });
  const weather = h('span', { class: 'home-weather', hidden: true });
  const inside = h('span', { class: 'home-inside', hidden: true });
  const hero = h(
    'section',
    { class: 'home-hero' },
    greeting,
    date,
    h('div', { class: 'home-chips' }, weather, inside),
  );

  const list = h('ul', { class: 'home-needs-list' });
  const empty = h('p', { class: 'home-needs-empty' });
  const needs = h(
    'section',
    { class: 'home-needs' },
    h('h2', {}, localize(currentHass, 'home.needsYou')),
    list,
    empty,
  );
  const root = h('section', { class: 'home-summary' }, h('style', { text: homeStyles }), hero, needs);

  function update(nextHass, now = new Date()) {
    currentHass = nextHass;
    const language = nextHass?.locale?.language;
    const name = greetingName(nextHass, hestia);
    greeting.textContent = name
      ? localize(nextHass, 'shell.greeting', { name })
      : localize(nextHass, 'shell.greetingNoName');
    date.textContent = now.toLocaleDateString(language ?? undefined, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });

    const weatherEntity = nextHass?.states?.[hestia.weather];
    const weatherTemperature = formattedTemperature(nextHass, weatherEntity, 'temperature');
    const weatherState = formattedState(nextHass, weatherEntity);
    weather.hidden = !weatherEntity;
    weather.textContent = weatherEntity
      ? (weatherTemperature
        ? localize(nextHass, 'home.weatherWithTemperature', {
          state: weatherState ?? weatherEntity.state,
          temperature: weatherTemperature,
        })
        : (weatherState ?? weatherEntity.state))
      : '';

    const insideEntity = insideTemperature(nextHass, hestia.rooms);
    inside.hidden = !insideEntity;
    inside.textContent = insideEntity
      ? localize(nextHass, 'shell.insideTemperature', {
        temperature: formattedState(nextHass, insideEntity) ?? insideEntity.state,
      })
      : '';

    needs.querySelector('h2').textContent = localize(nextHass, 'home.needsYou');
    list.replaceChildren();
    const problems = collectProblems(nextHass, hestia);
    const shown = problems.slice(0, maxRows);
    const hiddenCount = problems.length - shown.length;
    empty.hidden = problems.length > 0;
    empty.textContent = problems.length ? '' : localize(nextHass, 'home.needsEmpty');
    list.hidden = problems.length === 0;
    for (const row of shown) {
      const text = row.kinds.length > 1
        ? localize(nextHass, 'home.needsGrouped', {
          name: row.name,
          items: row.kinds.map((kind) => localize(nextHass, kindLabels[kind])).join(', '),
        })
        : localize(nextHass, kindKeys[row.kind], { name: row.name });
      const button = h(
        'button',
        {
          type: 'button',
          class: 'home-needs-row',
          dataset: { entity: row.id, kind: row.kind },
          onclick: () => {
            root.dispatchEvent(new CustomEvent('hass-more-info', {
              detail: { entityId: row.id },
              bubbles: true,
              composed: true,
            }));
          },
        },
        h('ha-icon', { class: 'home-needs-icon', icon: kindIcon(row.kind), 'aria-hidden': 'true' }),
        h('span', {}, text),
      );
      list.append(h('li', {}, button));
    }
    if (hiddenCount > 0) {
      list.append(h(
        'li',
        { class: 'home-needs-more' },
        localize(nextHass, 'home.needsMore', { count: hiddenCount }),
      ));
    }
  }

  function kindIcon(kind) {
    if (kind === 'lowBattery') return 'mdi:battery-alert';
    if (kind === 'unavailable') return 'mdi:alert-circle-outline';
    if (kind === 'update') return 'mdi:package-up';
    if (kind === 'connectivity') return 'mdi:lan-disconnect';
    return 'mdi:door-open';
  }

  update(hass);
  return { root, update };
}
