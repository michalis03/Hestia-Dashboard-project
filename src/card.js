import { ambientAllowed, createAmbient, resolveAmbient } from './ambient.js';
import { cardType, validateConfig, validateFloorplan } from './config.js';
import { saveSetup } from './dashboard.js';
import { HestiaEditor } from './editor.js';
import { localize } from './localize.js';
import { onboardingTag } from './onboarding.js';
import { generateDefaultPlan, isPlanEmpty } from './plan-layout.js';
import { createShell } from './shell.js';
import { summarizeRoom } from './summary.js';
import { sunPhasePalettes, sunThemeVariables } from './sun-theme.js';
import {
  resolveTheme, themeFonts, themeRadius, themeVariables, webFontHref,
} from './theme.js';
import { createPlanEditor } from './plan-editor.js';

const tag = 'hestia-community';
const editorTag = 'hestia-community-editor';
const toggleDomains = new Set(['light', 'switch', 'fan', 'input_boolean']);
// Replaced at build time by the package.json version, see rollup.config.js.
const version = '__HESTIA_VERSION__';

function element(tagName, text) {
  const node = document.createElement(tagName);
  node.textContent = text;
  return node;
}

// `logbook/get_events` reports `when` in Unix seconds. Accept a string or an
// ISO timestamp as well, so a future Home Assistant change cannot break this.
const toDate = (when) => new Date(typeof when === 'number' ? when * 1000 : when);

function climateControls(hass, name) {
  const group = document.createElement('div');
  group.className = 'climate';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', localize(hass, 'card.climateTarget'));
  const decrease = document.createElement('button');
  decrease.type = 'button';
  decrease.className = 'climate-step';
  decrease.setAttribute('aria-label', localize(hass, 'card.decreaseTarget', { name }));
  decrease.textContent = '−';
  const target = document.createElement('span');
  target.className = 'climate-target';
  const increase = document.createElement('button');
  increase.type = 'button';
  increase.className = 'climate-step';
  increase.setAttribute('aria-label', localize(hass, 'card.increaseTarget', { name }));
  increase.textContent = '+';
  group.append(decrease, target, increase);
  return { group, decrease, increase, target };
}

function summaryChip(iconName) {
  const chip = document.createElement('span');
  chip.className = 'chip';
  chip.hidden = true;
  const icon = document.createElement('ha-icon');
  icon.setAttribute('icon', iconName);
  icon.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span');
  chip.append(icon, text);
  return { chip, text };
}

function emptyState(hass) {
  const empty = document.createElement('div');
  empty.className = 'empty';
  const icon = document.createElement('ha-icon');
  icon.setAttribute('icon', 'mdi:home-outline');
  icon.setAttribute('aria-hidden', 'true');
  empty.append(
    icon,
    element('h2', localize(hass, 'card.emptyTitle')),
    element('p', localize(hass, 'card.emptyBody')),
  );
  return empty;
}

class HestiaCard extends HTMLElement {
  #config;
  #hestia;
  #rooms;
  #hass;
  #onboarding;
  #shell;
  #planEditor;
  #planEditButton;
  #view = 'home';
  #narrowQuery;
  #narrowListener = (event) => this.#shell?.setCompact(event.matches);
  #timeline = false;
  #timelineRequested = false;
  #timelineTitle;
  #timelineTrack;
  #timelineList;
  #timelineMessage;
  #floorplan;
  #floorplanTitle;
  #floorplanRooms = new Map();
  #schemeQuery;
  #schemeListener = () => this.#applyTheme();
  #fontLink;
  #states = new Map();
  #summaries = new Map();
  #ambient;
  #ambientIdleSeconds;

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
    this.#config = config;
    this.#timeline = config.timeline === true;
    this.#hestia = config.hestia === undefined ? undefined : validateConfig(config.hestia);
    this.#ambientIdleSeconds = resolveAmbient(this.#hestia?.ambient).idleSeconds;
    this.#rooms = this.#hestia?.rooms;
    // A home that has not drawn a plan still gets a deterministic grid, so the
    // House tab is useful on a fresh install. A drawn plan is never replaced.
    if (this.#hestia && this.#rooms?.length && isPlanEmpty(this.#hestia.plan)) {
      this.#hestia.plan = generateDefaultPlan(this.#rooms);
    }
    this.#floorplan = config.floorplan === undefined || !this.#rooms?.length
      ? undefined
      : validateFloorplan(config.floorplan, this.#rooms);
    this.#render();
  }

  set hass(hass) {
    this.#hass = hass;
    if (this.#onboarding) {
      // The first render can happen before `hass` arrives, so the save path is
      // attached here as well. Only an administrator gets one.
      if (hass?.user?.is_admin === true) this.#onboarding.save = (next) => this.#saveSetup(next);
      this.#onboarding.hass = hass;
    }
    this.#updateStates();
    this.#ensurePlanEdit();
    this.#loadTimeline();
  }

  #updateStates() {
    this.#applyTheme();
    this.#updateSummaries();
    this.#updateFloorplan();
    this.#shell?.update(this.#hass);
    this.#updateAmbient();
    for (const [id, { label, state, icon, toggle, climate }] of this.#states) {
      const entity = this.#hass?.states?.[id];
      const name = entity?.attributes?.friendly_name ?? id;
      const formatted = this.#formatState(entity);
      const value = climate && entity
        ? this.#climateText(entity, formatted)
        : (formatted ?? localize(this.#hass, 'card.missingEntity'));
      if (label.textContent !== name) label.textContent = name;
      if (label.title !== name) label.title = name;
      if (state.textContent !== value) state.textContent = value;
      icon.hidden = !entity;
      if (entity) {
        icon.hass = this.#hass;
        icon.stateObj = entity;
      }
      if (toggle) {
        toggle.hidden = !entity;
        if (entity) {
          toggle.checked = entity.state === 'on';
          toggle.disabled = entity.state === 'unavailable';
          toggle.setAttribute('aria-label', localize(this.#hass, 'card.toggleLabel', { name }));
        }
      }
      if (climate) {
        climate.group.hidden = !entity;
        if (entity) {
          const target = entity.attributes?.temperature;
          const unavailable = entity.state === 'unavailable';
          const atMin = target !== undefined && entity.attributes?.min_temp !== undefined
            && target <= entity.attributes.min_temp;
          const atMax = target !== undefined && entity.attributes?.max_temp !== undefined
            && target >= entity.attributes.max_temp;
          climate.target.textContent = this.#formatAttribute(entity, 'temperature') ?? '—';
          climate.decrease.disabled = unavailable || target === undefined || atMin;
          climate.increase.disabled = unavailable || target === undefined || atMax;
          climate.group.setAttribute('aria-label', localize(this.#hass, 'card.climateTarget'));
          climate.decrease.setAttribute('aria-label', localize(this.#hass, 'card.decreaseTarget', { name }));
          climate.increase.setAttribute('aria-label', localize(this.#hass, 'card.increaseTarget', { name }));
        }
      }
    }
  }

  #climateText(entity, mode) {
    const current = this.#formatAttribute(entity, 'current_temperature');
    return current !== undefined
      ? localize(this.#hass, 'card.climateState', { mode: mode ?? entity.state, current })
      : (mode ?? entity.state);
  }

  #formatAttribute(entity, attribute) {
    const value = entity?.attributes?.[attribute];
    if (value === undefined || value === null) return undefined;
    if (typeof this.#hass?.formatEntityAttributeValue === 'function') {
      return this.#hass.formatEntityAttributeValue(entity, attribute);
    }
    const unit = this.#hass?.config?.unit_system?.temperature;
    return unit ? `${value} ${unit}` : String(value);
  }

  #setTarget(entityId, direction) {
    const entity = this.#hass?.states?.[entityId];
    const target = entity?.attributes?.temperature;
    if (target === undefined) return;
    const step = entity.attributes?.target_temp_step > 0 ? entity.attributes.target_temp_step : 0.5;
    let next = target + direction * step;
    if (entity.attributes?.min_temp !== undefined) next = Math.max(next, entity.attributes.min_temp);
    if (entity.attributes?.max_temp !== undefined) next = Math.min(next, entity.attributes.max_temp);
    this.#hass.callService('climate', 'set_temperature', {
      entity_id: entityId,
      temperature: Math.round(next * 100) / 100,
    });
  }

  #applyTheme() {
    const theme = this.#hestia?.theme ?? (this.#config?.theme === 'sun' ? 'sky' : 'daylight');
    const prefersDark = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const resolved = resolveTheme(theme, {
      sun: this.#hass?.states?.['sun.sun'],
      prefersDark,
    });

    this.#applySchemeQuery(theme);
    this.#applyFonts();
    this.style.setProperty('--hestia-radius', themeRadius);

    if (!resolved) {
      // Sky without a usable sun keeps the Home Assistant theme untouched.
      this.removeAttribute('data-hestia-theme');
      this.removeAttribute('data-hestia-phase');
      for (const property of Object.keys(themeVariables)) this.style.removeProperty(property);
      this.#clearLegacySunTheme();
      return;
    }

    this.setAttribute('data-hestia-theme', resolved.id);
    for (const [property, key] of Object.entries(themeVariables)) {
      this.style.setProperty(property, resolved.palette[key]);
    }

    if (resolved.id === 'sky') {
      this.setAttribute('data-hestia-phase', resolved.phase);
      // Keep the v0.1.x sun option working: it read and set Home Assistant's
      // own variables rather than the Hestia contract.
      const legacy = sunPhasePalettes[resolved.phase];
      for (const [property, key] of Object.entries(sunThemeVariables)) {
        this.style.setProperty(property, legacy[key]);
      }
    } else {
      this.removeAttribute('data-hestia-phase');
      this.#clearLegacySunTheme();
    }
  }

  #clearLegacySunTheme() {
    for (const property of Object.keys(sunThemeVariables)) this.style.removeProperty(property);
  }

  #applyFonts() {
    const enabled = this.#hestia?.webFonts === true;
    const fonts = themeFonts(enabled);
    this.style.setProperty('--hestia-font-body', fonts.body);
    this.style.setProperty('--hestia-font-display', fonts.display);
    if (enabled) {
      if (!this.#fontLink) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = webFontHref;
        this.#fontLink = link;
      }
      if (this.#fontLink.parentNode !== this.shadowRoot) this.shadowRoot.prepend(this.#fontLink);
    } else if (this.#fontLink) {
      this.#fontLink.remove();
      this.#fontLink = undefined;
    }
  }

  #applySchemeQuery(theme) {
    if (theme !== 'device') {
      this.#schemeQuery?.removeEventListener?.('change', this.#schemeListener);
      this.#schemeQuery = undefined;
      return;
    }
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    if (this.#schemeQuery) return;
    this.#schemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
    this.#schemeQuery.addEventListener?.('change', this.#schemeListener);
  }

  #updateSummaries() {
    for (const { entityIds, chips } of this.#summaries.values()) {
      const summary = summarizeRoom(this.#hass, entityIds);
      chips.lights.chip.hidden = !summary.hasLights;
      chips.lights.text.textContent = localize(this.#hass, 'card.lightsOn', { count: summary.lightsOn });

      const temperature = this.#hass?.states?.[summary.temperatureId];
      chips.temperature.chip.hidden = !temperature;
      chips.temperature.text.textContent = this.#formatState(temperature) ?? '';

      const humidity = this.#hass?.states?.[summary.humidityId];
      chips.humidity.chip.hidden = !humidity;
      chips.humidity.text.textContent = this.#formatState(humidity) ?? '';

      chips.openings.chip.hidden = summary.openDoorsOrWindows === 0;
      chips.openings.text.textContent = localize(this.#hass, 'card.openings', {
        count: summary.openDoorsOrWindows,
      });
    }
  }

  #updateFloorplan() {
    if (this.#floorplanTitle) {
      this.#floorplanTitle.textContent = localize(this.#hass, 'card.floorplanTitle');
    }
    for (const { button, entityIds, name } of this.#floorplanRooms.values()) {
      const lit = entityIds.some((id) => id.startsWith('light.')
        && this.#hass?.states?.[id]?.state === 'on');
      button.classList.toggle('lit', lit);
      button.setAttribute('aria-label', localize(
        this.#hass,
        lit ? 'card.floorplanRoomOn' : 'card.floorplanRoomOff',
        { name },
      ));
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

  #toggle(entityId) {
    this.#hass?.callService('homeassistant', 'toggle', { entity_id: entityId });
  }

  // The wizard hands the finished setup here. A successful save returns the
  // card configuration that the dashboard now stores, so the card renders that
  // rather than its in-memory copy.
  async #saveSetup(next, options) {
    const result = await saveSetup(this.#hass, next, options);
    if (result.ok && result.config) this.setConfig(result.config);
    return result;
  }

  // `hass` can arrive after the first render, so the control is added when it
  // is known rather than only while building the House panel.
  #ensurePlanEdit() {
    if (this.#hass?.user?.is_admin !== true || !this.#rooms?.length) return;
    const panel = this.#shell?.panels.get('house');
    if (!panel || this.#planEditButton) return;
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'header-action';
    control.textContent = localize(this.#hass, 'planEditor.edit');
    control.addEventListener('click', () => this.#openPlanEditor());
    this.#planEditButton = control;
    panel.append(control);
  }

  // Administrators can redraw the plan from the House tab without opening the
  // card editor. Saving goes through the same dashboard write as the wizard,
  // so every refusal already covered there applies here too.
  #openPlanEditor() {
    if (!this.#hestia) return;
    this.#planEditor?.root.remove();
    let editor;
    editor = createPlanEditor({
      hass: this.#hass,
      hestia: this.#hestia,
      plan: this.#hestia.plan,
      onSave: (plan) => this.#saveSetup({
        ...this.#config,
        type: cardType,
        hestia: validateConfig({ ...this.#hestia, plan }),
      }, { current: this.#config }),
      onClose: () => {
        editor.root.remove();
        if (this.#planEditor === editor) this.#planEditor = undefined;
      },
    });
    this.#planEditor = editor;
    this.#shell?.panels.get('house')?.append(editor.root);
  }

  async #loadTimeline() {
    if (!this.#timeline || this.#timelineRequested || !this.#rooms?.length || !this.#timelineList) return;
    const entityIds = this.#rooms.flatMap((room) => room.entities);
    if (!entityIds.length || typeof this.#hass?.callWS !== 'function') return;
    this.#timelineRequested = true;
    this.#timelineTitle.textContent = localize(this.#hass, 'card.timelineTitle');

    const list = this.#timelineList;
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const end = new Date();
    try {
      const events = await this.#hass.callWS({
        type: 'logbook/get_events',
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        entity_ids: entityIds,
      });
      // The card was re-rendered while the request was running, so the
      // replacement render starts its own request.
      if (list !== this.#timelineList) return;
      this.#renderTimeline(start, end, Array.isArray(events) ? events : []);
    } catch {
      // Older Home Assistant versions or a restricted connection: keep the
      // module empty instead of failing the card.
      if (list === this.#timelineList) this.#timelineRequested = false;
    }
  }

  #renderTimeline(start, end, events) {
    this.#timelineTrack.replaceChildren();
    this.#timelineList.replaceChildren();
    const span = Math.max(end.getTime() - start.getTime(), 1);
    const shown = events
      .filter((event) => event?.entity_id && event.when && event.state !== undefined)
      .map((event) => ({ event, when: toDate(event.when) }))
      .filter(({ when }) => !Number.isNaN(when.getTime()))
      .sort((left, right) => left.when - right.when);
    if (!shown.length) {
      this.#timelineMessage.textContent = localize(this.#hass, 'card.timelineEmpty');
      return;
    }
    this.#timelineMessage.textContent = '';
    for (const { event, when } of shown) {
      const name = this.#hass?.states?.[event.entity_id]?.attributes?.friendly_name
        ?? event.name
        ?? event.entity_id;
      const position = Math.min(Math.max((when.getTime() - start.getTime()) / span, 0), 1) * 100;
      const marker = document.createElement('span');
      marker.className = 'timeline-marker';
      marker.style.left = `${position}%`;
      marker.title = `${this.#formatTime(when)} · ${name} · ${event.state}`;
      this.#timelineTrack.append(marker);

      const item = document.createElement('li');
      item.textContent = `${this.#formatTime(when)} · ${name} · ${event.state}`;
      this.#timelineList.append(item);
    }
  }

  #formatTime(date) {
    return date.toLocaleTimeString(this.#hass?.locale?.language ?? undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  connectedCallback() {
    this.#shell?.connect?.();
    this.#ambient?.connect();
  }

  disconnectedCallback() {
    this.#shell?.disconnect?.();
    this.#ambient?.disconnect();
  }

  // Ambient mode is allowed only for a coarse pointer on a wide screen, unless
  // the configuration forces it, and never while the house-empty entity says
  // the house is empty.
  #updateAmbient() {
    if (!this.#ambient) return;
    const coarse = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches === true
      : false;
    const width = typeof window === 'undefined' ? 0 : (window.innerWidth ?? 0);
    const allowed = ambientAllowed(this.#hestia?.ambient, coarse, width, this.#hass, this.#hestia);
    this.#ambient.update(this.#hass, allowed);
  }

  #render() {
    this.#shell?.destroy?.();
    this.#ambient?.destroy();
    this.#ambient = undefined;
    this.#states.clear();
    this.#summaries.clear();
    this.#floorplanTitle = undefined;
    this.#floorplanRooms.clear();
    this.#onboarding = undefined;
    this.#planEditor = undefined;
    this.#planEditButton = undefined;
    this.#timelineRequested = false;
    const style = element('style', `
      :host {
        display: block;
        color: var(--hestia-text, var(--primary-text-color, #2b2118));
        font-family: var(--hestia-font-body, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
      }
      ha-card {
        padding: 24px;
        background: var(--hestia-background, var(--ha-card-background, var(--card-background-color)));
        color: var(--hestia-text, var(--primary-text-color, #2b2118));
        border-radius: var(--hestia-radius, var(--ha-card-border-radius, 14px));
        box-shadow: var(--hestia-shadow);
        font-family: var(--hestia-font-body, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif);
      }
      h1 { margin: 0 0 18px; font-size: 1.5rem; font-weight: 500; font-family: var(--hestia-font-display); }
      h2 { margin: 0 0 12px; font-size: 1rem; font-weight: 500; font-family: var(--hestia-font-display); }
      .app { display: grid; gap: 16px; }
      .app-header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
      .app-header .greeting { margin: 0; flex: 1 1 12rem; }
      .clock { display: flex; flex-direction: column; color: var(--hestia-muted, var(--secondary-text-color, #555)); font-variant-numeric: tabular-nums; }
      .clock-time { font-size: 1.6rem; line-height: 1.1; color: var(--hestia-text, var(--primary-text-color, #212121)); font-family: var(--hestia-font-display); }
      .clock-date { font-size: 0.8rem; }
      .weather-chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; background: var(--hestia-surface, var(--secondary-background-color, #f5f5f5)); color: var(--hestia-muted, var(--secondary-text-color, #555)); font-size: 0.85rem; }
      .weather-chip[hidden] { display: none; }
      .weather-chip ha-icon { --mdc-icon-size: 20px; }
      .header-action { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 999px; background: var(--hestia-surface, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); cursor: pointer; }
      .app-body { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: start; gap: 16px; }
      .rail { display: flex; flex-direction: column; gap: 8px; padding: 8px; border-radius: var(--hestia-radius, 12px); background: var(--hestia-surface, var(--secondary-background-color, #f5f5f5)); }
      .rail-tabs, .rail-actions { display: flex; flex-direction: column; gap: 4px; }
      .rail-tab, .rail-action { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border: 0; border-radius: 8px; background: transparent; color: var(--hestia-text, var(--primary-text-color, #212121)); font: inherit; text-align: start; cursor: pointer; }
      .rail-tab ha-icon, .rail-action ha-icon { --mdc-icon-size: 20px; flex: none; }
      .rail-tab:hover, .rail-action:hover { background: var(--hestia-background, var(--card-background-color, #fff)); }
      .rail-tab[aria-current="page"] { background: var(--hestia-accent, var(--primary-color, #03a9f4)); color: var(--hestia-accent-text, var(--text-primary-color, #fff)); }
      .rail-tab:focus-visible, .rail-action:focus-visible, .header-action:focus-visible, .panel:focus-visible { outline: 2px solid var(--hestia-accent, var(--primary-color, #03a9f4)); outline-offset: 2px; }
      .rail-compact .label { display: none; }
      .rail-compact { align-items: center; }
      .app-compact .app-body { grid-template-columns: 1fr; }
      .app-compact .rail { flex-direction: row; justify-content: space-between; }
      .app-compact .rail-tabs, .app-compact .rail-actions { flex-direction: row; }
      .panels { min-width: 0; }
      .panel[hidden] { display: none; }
      .placeholder { margin: 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
      .rooms { display: grid; grid-template-columns: 1fr; gap: 12px; }
      @media (min-width: 600px) {
        .rooms { grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); }
      }
      .rooms > section { padding: 16px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: var(--hestia-radius, var(--ha-card-border-radius, 12px)); background: var(--hestia-surface, transparent); }
      .room-header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
      .room-header h2 { margin: 0; min-width: 0; }
      .room-open { padding: 4px 10px; font-size: 0.85rem; }
      .room-title { display: flex; align-items: center; gap: 6px; min-width: 0; }
      .room-title ha-icon { --mdc-icon-size: 20px; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
      .chips { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px; }
      .chip { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px; background: var(--hestia-background, var(--secondary-background-color, #f5f5f5)); color: var(--hestia-muted, var(--secondary-text-color, #555)); font-size: 0.8rem; white-space: nowrap; }
      .chip[hidden] { display: none; }
      .chip ha-icon { --mdc-icon-size: 16px; }
      .rows { display: flex; flex-direction: column; }
      .row { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 10px; }
      .row-main { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; padding-block: 5px; border-radius: 6px; cursor: pointer; }
      .row-main:hover { background: var(--hestia-background, var(--secondary-background-color, #f5f5f5)); }
      .row-main:focus-visible { outline: 2px solid var(--hestia-accent, var(--primary-color, #03a9f4)); outline-offset: 2px; }
      .row-main ha-state-icon { --mdc-icon-size: 20px; color: var(--hestia-muted, var(--state-icon-color, var(--primary-text-color, #333))); }
      .row-main ha-state-icon[hidden] { display: none; }
      .row ha-switch[hidden] { display: none; }
      .label, .state { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
      .state { text-align: end; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
      .climate { display: inline-flex; align-items: center; gap: 4px; }
      .climate[hidden] { display: none; }
      .climate-step { width: 28px; height: 28px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 50%; background: var(--hestia-background, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); font-size: 1rem; line-height: 1; cursor: pointer; }
      .climate-step:disabled { cursor: default; opacity: 0.5; }
      .climate-step:focus-visible { outline: 2px solid var(--hestia-accent, var(--primary-color, #03a9f4)); outline-offset: 2px; }
      .climate-target { min-width: 3.5em; text-align: center; color: var(--hestia-text, var(--primary-text-color, #212121)); white-space: nowrap; }
      .timeline { margin-top: 12px; padding: 16px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: var(--hestia-radius, var(--ha-card-border-radius, 12px)); background: var(--hestia-surface, transparent); }
      .timeline h2 { margin: 0; }
      .timeline-track { position: relative; height: 10px; margin: 12px 0 4px; border-radius: 999px; background: var(--hestia-background, var(--secondary-background-color, #f5f5f5)); }
      .timeline-marker { position: absolute; top: 50%; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 50%; background: var(--hestia-accent, var(--primary-color, #03a9f4)); }
      .timeline-events { margin: 8px 0 0; padding-left: 18px; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
      .timeline-empty { margin: 8px 0 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
      .floorplan { margin-top: 12px; padding: 16px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: var(--hestia-radius, var(--ha-card-border-radius, 12px)); background: var(--hestia-surface, transparent); }
      .floorplan h2 { margin: 0 0 12px; }
      .floorplan-canvas { position: relative; aspect-ratio: 3 / 2; border-radius: 8px; overflow: hidden; background: var(--hestia-background, var(--secondary-background-color, #f5f5f5)); }
      .floorplan-image { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
      .floorplan-room { position: absolute; display: grid; place-items: center; padding: 2px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 6px; background: color-mix(in srgb, var(--hestia-background, #fff) 72%, transparent); color: var(--hestia-text, var(--primary-text-color, #212121)); cursor: pointer; }
      .floorplan-room.lit { border-color: var(--hestia-accent, var(--primary-color, #03a9f4)); background: color-mix(in srgb, var(--hestia-accent, #03a9f4) 30%, transparent); box-shadow: 0 0 12px 2px var(--hestia-accent, var(--primary-color, #03a9f4)); }
      .floorplan-room:focus-visible { outline: 2px solid var(--hestia-accent, var(--primary-color, #03a9f4)); outline-offset: 2px; }
      .floorplan-label { max-width: 100%; padding: 1px 6px; border-radius: 999px; background: var(--hestia-background, var(--card-background-color, #fff)); font-size: 0.75rem; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
      .empty { display: grid; justify-items: center; gap: 8px; padding: 32px 16px; text-align: center; }
      .empty ha-icon { --mdc-icon-size: 40px; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
      .empty h2 { margin: 0; }
      .empty p { margin: 0; max-width: 32ch; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
      hestia-community-onboarding { display: grid; gap: 10px; }
      hestia-community-onboarding .step { margin: 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); font-size: 0.85rem; }
      hestia-community-onboarding h2 { margin: 0; }
      hestia-community-onboarding p { margin: 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
      hestia-community-onboarding .list { display: grid; gap: 6px; }
      hestia-community-onboarding fieldset { margin: 0; padding: 8px 12px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 8px; }
      hestia-community-onboarding fieldset label, hestia-community-onboarding .list > label { display: block; }
      hestia-community-onboarding .order-row { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; align-items: center; gap: 8px; }
      hestia-community-onboarding input[type="text"] { box-sizing: border-box; width: 100%; padding: 4px 6px; color: var(--hestia-text, var(--primary-text-color, #212121)); background: var(--hestia-background, var(--card-background-color, #fff)); border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 6px; }
      hestia-community-onboarding .actions { display: flex; flex-wrap: wrap; gap: 8px; }
      hestia-community-onboarding .actions button { padding: 6px 12px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 6px; background: var(--hestia-surface, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); cursor: pointer; }
      hestia-community-onboarding .actions button.primary { border-color: transparent; background: var(--hestia-accent, var(--primary-color, #03a9f4)); color: var(--hestia-accent-text, var(--text-primary-color, #fff)); }
      hestia-community-onboarding .actions button:disabled { cursor: default; opacity: 0.5; }
      hestia-community-onboarding .actions button:focus-visible { outline: 2px solid var(--hestia-accent, var(--primary-color, #03a9f4)); outline-offset: 2px; }
    `);
    const card = document.createElement('ha-card');
    let panel = card;
    if (!this.#rooms?.length) {
      this.#shell = undefined;
      this.#narrowQuery?.removeEventListener?.('change', this.#narrowListener);
      this.#narrowQuery = undefined;
      card.append(element('h1', localize(this.#hass, 'card.title')));
      if (this.#config?.hestia === undefined) {
        this.#onboarding = document.createElement(onboardingTag);
        this.#onboarding.config = this.#config;
        // Only an administrator gets a save path. Without it the wizard shows
        // the editor instructions and never attempts a websocket write.
        if (this.#hass?.user?.is_admin === true) {
          this.#onboarding.save = (next) => this.#saveSetup(next);
        }
        if (this.#hass) this.#onboarding.hass = this.#hass;
        card.append(this.#onboarding);
      } else {
        card.append(emptyState(this.#hass));
      }
    } else {
      this.#narrowQuery?.removeEventListener?.('change', this.#narrowListener);
      this.#narrowQuery = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(max-width: 600px)')
        : undefined;
      this.#shell = createShell({
        hass: this.#hass,
        hestia: this.#hestia ?? {},
        view: this.#view,
        compact: this.#narrowQuery?.matches === true,
        onSelect: (view) => { this.#view = view; },
      });
      this.#ambient = createAmbient({
        hass: this.#hass,
        hestia: this.#hestia ?? {},
        idleSeconds: this.#ambientIdleSeconds,
      });
      this.#narrowQuery?.addEventListener?.('change', this.#narrowListener);
      card.append(this.#shell.root);
      // Until the House tab's plan lands in its own item, the room overview
      // stays inside that tab so nothing the card already does is lost.
      panel = this.#shell.panels.get('house');
      panel.append(element('h1', localize(this.#hass, 'card.title')));

      const rooms = document.createElement('div');
      rooms.className = 'rooms';
      for (const room of this.#rooms) {
        const section = document.createElement('section');
        const entries = document.createElement('div');
        entries.className = 'rows';
        const header = document.createElement('div');
        header.className = 'room-header';
        const chips = document.createElement('div');
        chips.className = 'chips';
        const summaryChips = {
          lights: summaryChip('mdi:lightbulb-group-outline'),
          temperature: summaryChip('mdi:thermometer'),
          humidity: summaryChip('mdi:water-percent'),
          openings: summaryChip('mdi:door-open'),
        };
        chips.append(
          summaryChips.lights.chip,
          summaryChips.temperature.chip,
          summaryChips.humidity.chip,
          summaryChips.openings.chip,
        );
        const title = document.createElement('div');
        title.className = 'room-title';
        if (room.icon) {
          const roomIcon = document.createElement('ha-icon');
          roomIcon.className = 'room-icon';
          roomIcon.setAttribute('icon', room.icon);
          roomIcon.setAttribute('aria-hidden', 'true');
          title.append(roomIcon);
        }
        title.append(element('h2', room.label));
        const openRoom = document.createElement('button');
        openRoom.type = 'button';
        openRoom.className = 'room-open header-action';
        openRoom.textContent = localize(this.#hass, 'plan.openRoomShort');
        openRoom.setAttribute('aria-label', localize(this.#hass, 'plan.openRoom', { room: room.label }));
        openRoom.addEventListener('click', () => this.#shell?.openRoom(room.id, openRoom));
        header.append(title, chips, openRoom);
        section.append(header, entries);
        this.#summaries.set(room.id, { entityIds: room.entities, chips: summaryChips });
        for (const id of room.entities) {
          const row = document.createElement('div');
          row.className = 'row';
          const main = document.createElement('div');
          main.className = 'row-main';
          main.setAttribute('role', 'button');
          main.setAttribute('tabindex', '0');
          const icon = document.createElement('ha-state-icon');
          icon.setAttribute('aria-hidden', 'true');
          const label = element('span', id);
          label.className = 'label';
          const state = element('span', localize(this.#hass, 'card.waitingForState'));
          state.className = 'state';
          main.append(icon, label, state);
          main.addEventListener('click', () => this.#moreInfo(id));
          main.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              this.#moreInfo(id);
            }
          });
          row.append(main);
          const toggle = toggleDomains.has(id.split('.')[0]) ? document.createElement('ha-switch') : undefined;
          if (toggle) {
            toggle.addEventListener('change', () => this.#toggle(id));
            row.append(toggle);
          }
          const name = this.#hass?.states?.[id]?.attributes?.friendly_name ?? id;
          const climate = id.split('.')[0] === 'climate' ? climateControls(this.#hass, name) : undefined;
          if (climate) {
            climate.decrease.addEventListener('click', () => this.#setTarget(id, -1));
            climate.increase.addEventListener('click', () => this.#setTarget(id, 1));
            row.append(climate.group);
          }
          entries.append(row);
          this.#states.set(id, { label, state, icon, toggle, climate });
        }
        rooms.append(section);
      }
      panel.append(rooms);
      if (this.#floorplan && Object.keys(this.#floorplan.rooms).length) {
        const floorplan = document.createElement('section');
        floorplan.className = 'floorplan';
        this.#floorplanTitle = element('h2', localize(this.#hass, 'card.floorplanTitle'));
        floorplan.append(this.#floorplanTitle);
        const canvas = document.createElement('div');
        canvas.className = 'floorplan-canvas';
        if (this.#floorplan.image) {
          const image = document.createElement('img');
          image.className = 'floorplan-image';
          image.addEventListener('load', () => {
            // Match the coordinate box to the image so areas are not offset
            // by letterboxing when the plan is not 3:2.
            if (image.naturalWidth && image.naturalHeight) {
              canvas.style.aspectRatio = `${image.naturalWidth} / ${image.naturalHeight}`;
            }
          });
          image.src = this.#floorplan.image;
          image.alt = '';
          canvas.append(image);
        }
        for (const room of this.#rooms) {
          const area = this.#floorplan.rooms[room.id];
          if (!area) continue;
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'floorplan-room';
          button.style.left = `${area.x}%`;
          button.style.top = `${area.y}%`;
          button.style.width = `${area.width}%`;
          button.style.height = `${area.height}%`;
          const label = element('span', room.label);
          label.className = 'floorplan-label';
          button.append(label);
          const target = room.entities.find((id) => id.startsWith('light.')) ?? room.entities[0];
          if (target) button.addEventListener('click', () => this.#moreInfo(target));
          canvas.append(button);
          this.#floorplanRooms.set(room.id, { button, entityIds: room.entities, name: room.label });
        }
        floorplan.append(canvas);
        panel.append(floorplan);
      }
      if (this.#timeline) {
        const timeline = document.createElement('section');
        timeline.className = 'timeline';
        this.#timelineTitle = element('h2', localize(this.#hass, 'card.timelineTitle'));
        this.#timelineTrack = document.createElement('div');
        this.#timelineTrack.className = 'timeline-track';
        this.#timelineList = document.createElement('ul');
        this.#timelineList.className = 'timeline-events';
        this.#timelineMessage = element('p', '');
        this.#timelineMessage.className = 'timeline-empty';
        timeline.append(this.#timelineTitle, this.#timelineTrack, this.#timelineList, this.#timelineMessage);
        // Today's timeline is the first Home tab module. The placeholder goes
        // so the tab shows the timeline rather than "coming soon" above it.
        const home = this.#shell.panels.get('home');
        home.querySelector('.placeholder')?.remove();
        home.append(timeline);
      }
      this.#ensurePlanEdit();
    }
    this.shadowRoot.replaceChildren(style, card);
    if (this.#ambient) this.shadowRoot.append(this.#ambient.root);
    if (this.#ambient) this.#ambient.connect();
    this.#updateStates();
    this.#loadTimeline();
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
    name: localize(undefined, 'card.name'),
    description: localize(undefined, 'card.description'),
    preview: true,
  });
}
