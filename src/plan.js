// The House tab's SVG floor plan. Everything is built with the DOM helper, so
// the plan never parses markup; state changes update the existing nodes.
import { h } from './dom.js';
import { localize } from './localize.js';
import { placeRoomLabel } from './plan-labels.js';

const longPressMs = 500;

// The plan styles live with the view so the House tab does not need the card to
// carry them. Every colour falls back to Home Assistant's own variables.
const planStyles = `
  .plan { --hestia-plan-max: calc(100vh - 13rem); padding: 16px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: var(--hestia-radius, var(--ha-card-border-radius, 12px)); background: var(--hestia-surface, var(--secondary-background-color, #f5f5f5)); }
  .plan h2 { margin: 0 0 12px; }
  .plan-chips { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 10px; }
  .plan-canvas { display: grid; justify-items: center; border-radius: 8px; overflow: hidden; background: var(--hestia-background, var(--card-background-color, #fff)); }
  .plan-svg { display: block; width: min(100%, var(--hestia-plan-max)); max-height: var(--hestia-plan-max); height: auto; aspect-ratio: 1 / 1; }
  .plan-room { fill: color-mix(in srgb, var(--hestia-surface, #f5f5f5) 82%, transparent); stroke: var(--hestia-border, #ddd); stroke-width: 0.6; cursor: pointer; }
  .plan-room.lit { fill: color-mix(in srgb, var(--hestia-accent, #03a9f4) 26%, transparent); stroke: var(--hestia-accent, #03a9f4); }
  .plan-room:focus-visible { stroke-width: 1.4; }
  .plan-room-label { fill: var(--hestia-text, var(--primary-text-color, #212121)); font-size: 3.2px; font-weight: 600; pointer-events: none; }
  .plan-room-temperature, .plan-room-humidity { fill: var(--hestia-muted, var(--secondary-text-color, #555)); font-size: 2.6px; pointer-events: none; }
  .plan-room-temperature.is-empty, .plan-room-humidity.is-empty { display: none; }
  .plan-wall { stroke: var(--hestia-text, #212121); stroke-width: 1.4; stroke-linecap: round; }
  .plan-door { fill: var(--hestia-accent, #03a9f4); opacity: 0.7; }
  .plan-fixture { fill: var(--hestia-muted, #777); opacity: 0.6; }
  .plan-device { fill: var(--hestia-muted, #777); stroke: var(--hestia-border, #ddd); stroke-width: 0.5; cursor: pointer; }
  .plan-device.on { fill: var(--hestia-accent, #03a9f4); stroke: var(--hestia-accent, #03a9f4); }
  .plan-device.unavailable, .plan-device.missing { opacity: 0.4; }
  .plan-device:focus-visible { stroke-width: 1.4; }
  .plan-controls, .plan-room-panel { display: grid; gap: 8px; margin-top: 12px; padding: 12px; border: 1px solid var(--hestia-border, #ddd); border-radius: 10px; background: var(--hestia-background, var(--card-background-color, #fff)); }
  .plan-controls[hidden], .plan-room-panel[hidden] { display: none; }
  .plan-controls-title { margin: 0; font-size: 0.95rem; }
  .plan-control-row { display: grid; grid-template-columns: 8rem minmax(0, 1fr); align-items: center; gap: 8px; }
  .plan-control-row[hidden] { display: none; }
  .plan-control-actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .plan-control-action { justify-self: start; width: auto; padding: 6px 12px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 8px; background: var(--hestia-surface, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); font: inherit; cursor: pointer; }
  .plan-control-action:focus-visible { outline: 2px solid var(--hestia-accent, #03a9f4); outline-offset: 2px; }
  .plan-room-panel { max-height: 70vh; overflow: auto; }
  .plan-room-panel-body { display: grid; gap: 12px; }
  .plan-room-group { display: grid; gap: 6px; }
  .plan-room-group h3 { margin: 0; font-size: 0.9rem; }
  .plan-room-device { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px; padding: 8px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 8px; }
  .plan-room-device-name, .plan-room-device-state { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .plan-room-device-state { color: var(--hestia-muted, var(--secondary-text-color, #555)); text-align: end; }
  .plan-room-device-controls { grid-column: 1 / -1; display: grid; gap: 4px; }
  .plan-room-sensor { display: flex; justify-content: space-between; gap: 8px; }
  .plan-room-sensor-value { color: var(--hestia-muted, var(--secondary-text-color, #555)); }
  .plan-room-empty { margin: 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
  .plan-climate { display: flex; align-items: center; gap: 8px; }
  .plan-climate-target { min-width: 4em; text-align: center; }
`;
const lightDomains = new Set(['light']);
const doorClasses = new Set(['door', 'garage_door', 'opening', 'window']);
const motionClasses = new Set(['motion', 'occupancy', 'presence']);
const colourModes = new Set(['hs', 'rgb', 'rgbw', 'rgbww', 'xy']);

function formattedState(hass, entity) {
  if (!entity) return undefined;
  return typeof hass?.formatEntityState === 'function'
    ? hass.formatEntityState(entity)
    : entity.state;
}

function formattedAttribute(hass, entity, attribute) {
  const value = entity?.attributes?.[attribute];
  if (value === undefined || value === null) return undefined;
  if (typeof hass?.formatEntityAttributeValue === 'function') {
    return hass.formatEntityAttributeValue(entity, attribute);
  }
  return String(value);
}

function firstWithClass(hass, ids, deviceClass) {
  for (const id of ids) {
    const entity = hass?.states?.[id];
    if (entity?.attributes?.device_class === deviceClass) return entity;
  }
  return undefined;
}

function rgbToHex(rgb) {
  if (!Array.isArray(rgb) || rgb.length !== 3) return '#ffffff';
  return `#${rgb.map((channel) => Math.max(0, Math.min(255, Math.round(channel)))
    .toString(16)
    .padStart(2, '0'))
    .join('')}`;
}

function hexToRgb(hex) {
  return hex.replace('#', '').match(/../g).map((channel) => parseInt(channel, 16));
}

function supportsBrightness(entity) {
  const modes = entity?.attributes?.supported_color_modes;
  return entity?.attributes?.brightness !== undefined
    || entity?.attributes?.brightness_pct !== undefined
    || (Array.isArray(modes) && modes.some((mode) => mode !== 'onoff'));
}

function supportsColourTemperature(entity) {
  const modes = entity?.attributes?.supported_color_modes;
  return Array.isArray(modes) && modes.includes('color_temp');
}

function supportsColour(entity) {
  const modes = entity?.attributes?.supported_color_modes;
  return Array.isArray(modes) && modes.some((mode) => colourModes.has(mode));
}

function statusChip(iconName, className) {
  const label = h('span', {});
  const chip = h(
    'span',
    { class: ['chip', className], hidden: true },
    h('ha-icon', { icon: iconName, 'aria-hidden': 'true' }),
    label,
  );
  return { chip, label };
}

/**
 * Build the House tab plan and return its root plus an in-place updater.
 * `plan` is the validated `hestia.plan`; `rooms` is the configured room list.
 */
export function createPlanView({ hass, plan, rooms = [] }) {
  let currentHass = hass;
  const roomConfig = new Map(rooms.map((room) => [room.id, room]));
  const roomNodes = new Map();
  const markers = new Map();
  let controlEntity;
  let controlTimer;
  let panelRoom;
  let panelOpener;
  let panelUpdate = () => {};

  const doors = statusChip('mdi:door-open', 'plan-chip-doors');
  const motion = statusChip('mdi:motion-sensor', 'plan-chip-motion');
  const lightsOff = statusChip('mdi:lightbulb-off-outline', 'plan-chip-lights-off');
  const chips = h('div', { class: 'plan-chips' }, doors.chip, motion.chip);
  const temperatureChips = new Map();

  const roomGroup = h('g', { class: 'plan-rooms' });
  const wallGroup = h('g', { class: 'plan-walls' });
  const decorGroup = h('g', { class: 'plan-decor' });
  const deviceGroup = h('g', { class: 'plan-devices' });
  const svg = h(
    'svg',
    {
      class: 'plan-svg',
      viewBox: '0 0 100 100',
      role: 'group',
      'aria-label': localize(currentHass, 'plan.title'),
    },
    roomGroup,
    wallGroup,
    decorGroup,
    deviceGroup,
  );

  const controlsTitle = h('h3', { class: 'plan-controls-title' });
  const brightnessRow = h(
    'label',
    { class: 'plan-control-row', hidden: true },
    h('span', {}, localize(currentHass, 'plan.brightness')),
    h('input', { type: 'range', min: '0', max: '100', step: '1', class: 'plan-brightness' }),
  );
  const colourTemperatureRow = h(
    'label',
    { class: 'plan-control-row', hidden: true },
    h('span', {}, localize(currentHass, 'plan.colourTemperature')),
    h('input', { type: 'range', min: '153', max: '500', step: '1', class: 'plan-colour-temperature' }),
  );
  const colourRow = h(
    'label',
    { class: 'plan-control-row', hidden: true },
    h('span', {}, localize(currentHass, 'plan.colour')),
    h('input', { type: 'color', class: 'plan-colour' }),
  );
  const moreInfo = h(
    'button',
    {
      type: 'button',
      class: 'plan-control-action',
      onclick: () => {
        if (!controlEntity) return;
        section.dispatchEvent(new CustomEvent('hass-more-info', {
          detail: { entityId: controlEntity },
          bubbles: true,
          composed: true,
        }));
      },
    },
    localize(currentHass, 'plan.moreInfo'),
  );
  const closeControls = h(
    'button',
    {
      type: 'button',
      class: 'plan-control-action',
      'aria-label': localize(currentHass, 'plan.close'),
      onclick: () => { controls.hidden = true; },
    },
    '×',
  );
  const controls = h(
    'div',
    { class: 'plan-controls', hidden: true },
    controlsTitle,
    brightnessRow,
    colourTemperatureRow,
    colourRow,
    h('div', { class: 'plan-control-actions' }, moreInfo, closeControls),
  );

  const roomPanelTitle = h('h2', {});
  const roomPanelClose = h(
    'button',
    {
      type: 'button',
      class: 'plan-control-action',
      'aria-label': localize(currentHass, 'plan.close'),
      onclick: () => closeRoom(),
    },
    localize(currentHass, 'plan.close'),
  );
  const roomPanelBody = h('div', { class: 'plan-room-panel-body' });
  const roomPanel = h(
    'section',
    { class: 'plan-room-panel', hidden: true, role: 'region' },
    roomPanelTitle,
    roomPanelClose,
    roomPanelBody,
  );
  roomPanel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    closeRoom();
  });

  const title = h('h2', {}, localize(currentHass, 'plan.title'));
  const section = h(
    'section',
    { class: 'plan' },
    h('style', { text: planStyles }),
    title,
    chips,
    h('div', { class: 'plan-canvas' }, svg),
    controls,
    roomPanel,
  );

  function toggle(entityId) {
    currentHass?.callService('homeassistant', 'toggle', { entity_id: entityId });
  }

  function moreInfoFor(entityId) {
    section.dispatchEvent(new CustomEvent('hass-more-info', {
      detail: { entityId },
      bubbles: true,
      composed: true,
    }));
  }

  function closeRoom() {
    if (roomPanel.hidden) return;
    roomPanel.hidden = true;
    panelRoom = undefined;
    panelUpdate = () => {};
    const opener = panelOpener;
    panelOpener = undefined;
    opener?.focus?.();
  }

  function addLight(group, entityId, updaters) {
    const fallbackName = currentHass?.states?.[entityId]?.attributes?.friendly_name ?? entityId;
    const name = h('span', { class: 'plan-room-device-name' });
    const state = h('span', { class: 'plan-room-device-state' });
    const toggleButton = h('button', {
      type: 'button',
      class: 'plan-control-action',
      onclick: () => toggle(entityId),
    });
    const brightness = h(
      'label',
      { class: 'plan-control-row', hidden: true },
      h('span', {}, localize(currentHass, 'plan.brightness')),
      h('input', { type: 'range', min: '1', max: '100', step: '1' }),
    );
    const colourTemperature = h(
      'label',
      { class: 'plan-control-row', hidden: true },
      h('span', {}, localize(currentHass, 'plan.colourTemperature')),
      h('input', { type: 'range', min: '153', max: '500', step: '1' }),
    );
    const colour = h(
      'label',
      { class: 'plan-control-row', hidden: true },
      h('span', {}, localize(currentHass, 'plan.colour')),
      h('input', { type: 'color' }),
    );
    brightness.querySelector('input').addEventListener('change', (event) => {
      currentHass?.callService('light', 'turn_on', {
        entity_id: entityId,
        brightness_pct: Number(event.target.value),
      });
    });
    colourTemperature.querySelector('input').addEventListener('change', (event) => {
      currentHass?.callService('light', 'turn_on', {
        entity_id: entityId,
        color_temp: Number(event.target.value),
      });
    });
    colour.querySelector('input').addEventListener('change', (event) => {
      currentHass?.callService('light', 'turn_on', {
        entity_id: entityId,
        rgb_color: hexToRgb(event.target.value),
      });
    });

    const row = h(
      'div',
      { class: 'plan-room-device' },
      name,
      state,
      toggleButton,
      h('div', { class: 'plan-room-device-controls' }, brightness, colourTemperature, colour),
    );
    row.dataset.entity = entityId;
    group.append(row);

    updaters.push((nextHass) => {
      const entity = nextHass?.states?.[entityId];
      const entityName = entity?.attributes?.friendly_name ?? fallbackName;
      const text = formattedState(nextHass, entity) ?? localize(nextHass, 'card.missingEntity');
      name.textContent = entityName;
      state.textContent = text;
      toggleButton.textContent = text;
      toggleButton.disabled = !entity || entity.state === 'unavailable';
      toggleButton.setAttribute('aria-label', localize(nextHass, 'card.toggleLabel', { name: entityName }));
      brightness.hidden = !supportsBrightness(entity);
      if (!brightness.hidden) {
        brightness.querySelector('input').value = String(entity?.attributes?.brightness_pct ?? 100);
      }
      colourTemperature.hidden = !supportsColourTemperature(entity);
      if (!colourTemperature.hidden) {
        const min = entity?.attributes?.min_mireds ?? 153;
        const max = entity?.attributes?.max_mireds ?? 500;
        const input = colourTemperature.querySelector('input');
        input.min = String(min);
        input.max = String(max);
        input.value = String(entity?.attributes?.color_temp ?? Math.round((min + max) / 2));
      }
      colour.hidden = !supportsColour(entity);
      if (!colour.hidden) colour.querySelector('input').value = rgbToHex(entity?.attributes?.rgb_color);
    });
  }

  function addClimate(group, entityId, updaters) {
    const target = h('span', { class: 'plan-climate-target' });
    const decrease = h('button', {
      type: 'button',
      class: 'plan-control-action',
      onclick: () => setTemperature(entityId, -1),
    }, '−');
    const increase = h('button', {
      type: 'button',
      class: 'plan-control-action',
      onclick: () => setTemperature(entityId, 1),
    }, '+');
    group.append(h('div', { class: 'plan-climate' }, decrease, target, increase));

    updaters.push((nextHass) => {
      const entity = nextHass?.states?.[entityId];
      const name = entity?.attributes?.friendly_name ?? entityId;
      const value = entity?.attributes?.temperature;
      const unavailable = entity?.state === 'unavailable';
      const atMin = value !== undefined && entity?.attributes?.min_temp !== undefined
        && value <= entity.attributes.min_temp;
      const atMax = value !== undefined && entity?.attributes?.max_temp !== undefined
        && value >= entity.attributes.max_temp;
      target.textContent = formattedAttribute(nextHass, entity, 'temperature') ?? '—';
      decrease.disabled = !entity || unavailable || value === undefined || atMin;
      increase.disabled = !entity || unavailable || value === undefined || atMax;
      decrease.setAttribute('aria-label', localize(nextHass, 'card.decreaseTarget', { name }));
      increase.setAttribute('aria-label', localize(nextHass, 'card.increaseTarget', { name }));
    });
  }

  function addSensor(group, label, entityId, updaters) {
    const value = h('span', { class: 'plan-room-sensor-value' });
    group.append(h('div', { class: 'plan-room-sensor' }, h('span', {}, label), value));
    updaters.push((nextHass) => {
      value.textContent = formattedState(nextHass, nextHass?.states?.[entityId])
        ?? localize(nextHass, 'card.missingEntity');
    });
  }

  function setTemperature(entityId, direction) {
    const entity = currentHass?.states?.[entityId];
    const value = entity?.attributes?.temperature;
    if (value === undefined) return;
    const step = entity.attributes?.target_temp_step > 0 ? entity.attributes.target_temp_step : 0.5;
    let next = value + direction * step;
    if (entity.attributes?.min_temp !== undefined) next = Math.max(next, entity.attributes.min_temp);
    if (entity.attributes?.max_temp !== undefined) next = Math.min(next, entity.attributes.max_temp);
    currentHass?.callService('climate', 'set_temperature', {
      entity_id: entityId,
      temperature: Math.round(next * 100) / 100,
    });
  }

  function buildRoomPanel(room) {
    roomPanelBody.replaceChildren();
    panelUpdate = () => {};
    if (!room.entities?.length) {
      roomPanelBody.append(h('p', { class: 'plan-room-empty' }, localize(currentHass, 'plan.roomEmpty')));
      return;
    }
    const updaters = [];
    const lights = room.entities.filter((id) => lightDomains.has(id.split('.')[0]));
    if (lights.length) {
      const group = h('section', { class: 'plan-room-group' },
        h('h3', {}, localize(currentHass, 'plan.lightsTitle')));
      for (const id of lights) addLight(group, id, updaters);
      roomPanelBody.append(group);
    }

    const climateId = room.entities.find((id) => id.split('.')[0] === 'climate');
    if (climateId) {
      const group = h('section', { class: 'plan-room-group' },
        h('h3', {}, localize(currentHass, 'plan.climateTitle')));
      addClimate(group, climateId, updaters);
      roomPanelBody.append(group);
    }

    const temperatureId = room.entities.find(
      (id) => currentHass?.states?.[id]?.attributes?.device_class === 'temperature',
    );
    const humidityId = room.entities.find(
      (id) => currentHass?.states?.[id]?.attributes?.device_class === 'humidity',
    );
    if (temperatureId || humidityId) {
      const group = h('section', { class: 'plan-room-group' },
        h('h3', {}, localize(currentHass, 'plan.sensorsTitle')));
      if (temperatureId) addSensor(group, localize(currentHass, 'plan.temperatureLabel'), temperatureId, updaters);
      if (humidityId) addSensor(group, localize(currentHass, 'plan.humidityLabel'), humidityId, updaters);
      roomPanelBody.append(group);
    }

    const sensorIds = room.entities.filter((id) => {
      const deviceClass = currentHass?.states?.[id]?.attributes?.device_class;
      return motionClasses.has(deviceClass) || doorClasses.has(deviceClass);
    });
    if (sensorIds.length) {
      const group = h('section', { class: 'plan-room-group' },
        h('h3', {}, localize(currentHass, 'plan.sensorsTitle')));
      for (const id of sensorIds) {
        const entity = currentHass?.states?.[id];
        addSensor(group, entity?.attributes?.friendly_name ?? id, id, updaters);
      }
      roomPanelBody.append(group);
    }

    panelUpdate = (nextHass) => {
      for (const update of updaters) update(nextHass);
    };
    panelUpdate(currentHass);
  }

  function openRoom(roomId, opener) {
    const room = roomConfig.get(roomId);
    if (!room) return;
    panelRoom = room;
    panelOpener = opener;
    roomPanelTitle.textContent = room.label;
    buildRoomPanel(room);
    roomPanel.hidden = false;
    roomPanelClose.focus?.();
  }

  function openControls(entityId) {
    const entity = currentHass?.states?.[entityId];
    controlEntity = entityId;
    controlsTitle.textContent = localize(currentHass, 'plan.controlsTitle', {
      name: entity?.attributes?.friendly_name ?? entityId,
    });
    brightnessRow.hidden = !supportsBrightness(entity);
    brightnessRow.querySelector('input').value = String(entity?.attributes?.brightness_pct ?? 100);
    colourTemperatureRow.hidden = !supportsColourTemperature(entity);
    const min = entity?.attributes?.min_mireds ?? 153;
    const max = entity?.attributes?.max_mireds ?? 500;
    const colourTemperature = colourTemperatureRow.querySelector('input');
    colourTemperature.min = String(min);
    colourTemperature.max = String(max);
    colourTemperature.value = String(entity?.attributes?.color_temp ?? Math.round((min + max) / 2));
    colourRow.hidden = !supportsColour(entity);
    colourRow.querySelector('input').value = rgbToHex(entity?.attributes?.rgb_color);
    controls.hidden = false;
  }

  brightnessRow.querySelector('input').addEventListener('change', (event) => {
    if (!controlEntity) return;
    currentHass?.callService('light', 'turn_on', {
      entity_id: controlEntity,
      brightness_pct: Number(event.target.value),
    });
  });
  colourTemperatureRow.querySelector('input').addEventListener('change', (event) => {
    if (!controlEntity) return;
    currentHass?.callService('light', 'turn_on', {
      entity_id: controlEntity,
      color_temp: Number(event.target.value),
    });
  });
  colourRow.querySelector('input').addEventListener('change', (event) => {
    if (!controlEntity) return;
    currentHass?.callService('light', 'turn_on', {
      entity_id: controlEntity,
      rgb_color: hexToRgb(event.target.value),
    });
  });

  function bindMarker(marker, entityId, isLight) {
    const activate = () => {
      if (marker.dataset.suppressClick === 'true') {
        marker.dataset.suppressClick = 'false';
        return;
      }
      if (isLight) toggle(entityId);
      else moreInfoFor(entityId);
    };
    marker.addEventListener('click', (event) => {
      event.preventDefault?.();
      activate();
    });
    marker.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      activate();
    });
    if (!isLight) return;
    const start = () => {
      clearTimeout(controlTimer);
      marker.dataset.suppressClick = 'false';
      controlTimer = setTimeout(() => {
        marker.dataset.suppressClick = 'true';
        openControls(entityId);
      }, longPressMs);
    };
    const stop = () => {
      clearTimeout(controlTimer);
      if (marker.dataset.suppressClick === 'true') {
        // Let the click that follows a release see the suppression, then clear it.
        setTimeout(() => { marker.dataset.suppressClick = 'false'; }, 0);
      }
    };
    marker.addEventListener('pointerdown', start);
    marker.addEventListener('pointerup', stop);
    marker.addEventListener('pointerleave', stop);
    marker.addEventListener('pointercancel', stop);
  }

  function markerLabel(entity, entityId) {
    const name = entity?.attributes?.friendly_name ?? entityId;
    const state = formattedState(currentHass, entity) ?? localize(currentHass, 'card.missingEntity');
    return localize(currentHass, 'plan.deviceLabel', { name, state });
  }

  for (const entry of plan.rooms ?? []) {
    const room = roomConfig.get(entry.room);
    if (!room) continue;
    const points = entry.points.map(([x, y]) => `${x},${y}`).join(' ');
    const polygon = h('polygon', {
      class: 'plan-room',
      points,
      tabindex: '0',
      role: 'button',
      'aria-label': room.label,
      onclick: () => openRoom(room.id, polygon),
      onkeydown: (event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        openRoom(room.id, polygon);
      },
    });
    polygon.dataset.room = room.id;
    // The stored device coordinates stay untouched; only the label moves, to
    // the nearest position inside the room that clears every marker in the
    // plan, so a neighbouring room's marker cannot cover it either.
    const centre = placeRoomLabel(entry.points, plan.devices ?? [], room.label);
    const label = h(
      'text',
      { class: 'plan-room-label', x: centre.x, y: centre.y, 'text-anchor': 'middle' },
      room.label,
    );
    const temperatureText = h('text', {
      class: 'plan-room-temperature is-empty',
      x: centre.x,
      y: centre.y + 4,
      'text-anchor': 'middle',
    });
    const humidityText = h('text', {
      class: 'plan-room-humidity is-empty',
      x: centre.x,
      y: centre.y + 8,
      'text-anchor': 'middle',
    });
    roomGroup.append(polygon, label, temperatureText, humidityText);
    roomNodes.set(room.id, { polygon, temperatureText, humidityText, entityIds: room.entities ?? [] });
    const roomTemperature = statusChip('mdi:thermometer', 'plan-chip-temperature');
    roomTemperature.chip.dataset.room = room.id;
    chips.append(roomTemperature.chip);
    temperatureChips.set(room.id, roomTemperature);
  }
  chips.append(lightsOff.chip);

  for (const wall of plan.walls ?? []) {
    const [[x1, y1], [x2, y2]] = wall.points;
    wallGroup.append(h('line', { class: 'plan-wall', x1, y1, x2, y2 }));
  }
  for (const door of plan.doors ?? []) {
    decorGroup.append(h('rect', {
      class: 'plan-door', x: door.x - 2, y: door.y - 2, width: 4, height: 4, rx: 1,
    }));
  }
  for (const fixture of plan.fixtures ?? []) {
    const node = h('circle', { class: 'plan-fixture', cx: fixture.x, cy: fixture.y, r: 1.6 });
    node.append(h('svg:title', {}, fixture.kind));
    node.setAttribute('aria-label', fixture.kind);
    decorGroup.append(node);
  }
  for (const device of plan.devices ?? []) {
    const domain = device.entity.split('.')[0];
    const entity = currentHass?.states?.[device.entity];
    const marker = h('circle', {
      class: ['plan-device', `plan-device-${domain}`],
      cx: device.x,
      cy: device.y,
      r: 2.4,
      tabindex: '0',
      role: 'button',
      'aria-label': markerLabel(entity, device.entity),
    });
    marker.dataset.entity = device.entity;
    marker.append(h('svg:title', {}, markerLabel(entity, device.entity)));
    bindMarker(marker, device.entity, lightDomains.has(domain));
    deviceGroup.append(marker);
    markers.set(device.entity, marker);
  }

  function updateRoomReadouts(nextHass) {
    for (const { temperatureText, humidityText, entityIds } of roomNodes.values()) {
      const temperatureEntity = firstWithClass(nextHass, entityIds, 'temperature');
      const humidityEntity = firstWithClass(nextHass, entityIds, 'humidity');
      temperatureText.textContent = formattedState(nextHass, temperatureEntity) ?? '';
      temperatureText.classList.toggle('is-empty', !temperatureEntity);
      humidityText.textContent = formattedState(nextHass, humidityEntity) ?? '';
      humidityText.classList.toggle('is-empty', !humidityEntity);
    }
  }

  function updateStatus(nextHass) {
    const ids = rooms.flatMap((room) => room.entities ?? []);
    const entities = ids.map((id) => nextHass?.states?.[id]).filter(Boolean);
    const openDoors = entities.filter((entity) => doorClasses.has(entity.attributes?.device_class)
      && entity.state === 'on').length;
    const moving = entities.filter((entity) => motionClasses.has(entity.attributes?.device_class)
      && entity.state === 'on').length;
    const lights = entities.filter((entity) => lightDomains.has(entity.entity_id.split('.')[0]));

    doors.chip.hidden = openDoors === 0;
    doors.label.textContent = localize(nextHass, 'plan.openDoors', { count: openDoors });
    motion.chip.hidden = moving === 0;
    motion.label.textContent = localize(nextHass, 'plan.motion', { count: moving });
    for (const [roomId, chip] of temperatureChips) {
      const room = roomConfig.get(roomId);
      const inside = firstWithClass(nextHass, room?.entities ?? [], 'temperature');
      chip.chip.hidden = !inside;
      chip.label.textContent = inside
        ? localize(nextHass, 'plan.roomTemperature', {
          room: room.label,
          temperature: formattedState(nextHass, inside) ?? inside.state,
        })
        : '';
    }
    lightsOff.chip.hidden = !(lights.length > 0 && lights.every((entity) => entity.state !== 'on'));
    lightsOff.label.textContent = localize(nextHass, 'plan.lightsOff');
  }

  function update(nextHass) {
    currentHass = nextHass;
    updateStatus(nextHass);
    updateRoomReadouts(nextHass);
    if (panelRoom) panelUpdate(nextHass);
    for (const [entityId, marker] of markers) {
      const entity = nextHass?.states?.[entityId];
      marker.classList.toggle('on', entity?.state === 'on');
      marker.classList.toggle('unavailable', entity?.state === 'unavailable');
      marker.classList.toggle('missing', !entity);
      const label = markerLabel(entity, entityId);
      marker.setAttribute('aria-label', label);
      marker.querySelector('title').textContent = label;
      if (controlEntity === entityId && !controls.hidden) {
        controlsTitle.textContent = localize(nextHass, 'plan.controlsTitle', {
          name: entity?.attributes?.friendly_name ?? entityId,
        });
      }
    }
    for (const [roomId, node] of roomNodes) {
      const room = roomConfig.get(roomId);
      const lit = (room?.entities ?? []).some((id) => nextHass?.states?.[id]?.state === 'on'
        && lightDomains.has(id.split('.')[0]));
      node.polygon.classList.toggle('lit', lit);
    }
    svg.setAttribute('aria-label', localize(nextHass, 'plan.title'));
    title.textContent = localize(nextHass, 'plan.title');
    moreInfo.textContent = localize(nextHass, 'plan.moreInfo');
    closeControls.setAttribute('aria-label', localize(nextHass, 'plan.close'));
    roomPanelClose.setAttribute('aria-label', localize(nextHass, 'plan.close'));
    roomPanelClose.textContent = localize(nextHass, 'plan.close');
    brightnessRow.querySelector('span').textContent = localize(nextHass, 'plan.brightness');
    colourTemperatureRow.querySelector('span').textContent = localize(nextHass, 'plan.colourTemperature');
    colourRow.querySelector('span').textContent = localize(nextHass, 'plan.colour');
  }

  update(hass);
  return { root: section, update, openRoom };
}
