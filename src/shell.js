// The app shell: rail, header and client-side tabs, shared by the card and its
// tests. Every node is built with the DOM helper; nothing here parses markup.
import { createAnnouncements } from './announcements.js';
import { h } from './dom.js';
import { createHomeSummary } from './home-summary.js';
import { createMoods } from './moods.js';
import { createClimateTab } from './climate.js';
import { localize } from './localize.js';
import { createMusicTab } from './music.js';
import { createPlanView } from './plan.js';
import { createTodoList } from './todo.js';
import { createSystemTab } from './system.js';

export const shellTabs = [
  { id: 'home', key: 'shell.tabHome', icon: 'mdi:home-outline' },
  { id: 'house', key: 'shell.tabHouse', icon: 'mdi:home-city-outline' },
  { id: 'climate', key: 'shell.tabClimate', icon: 'mdi:thermostat' },
  { id: 'music', key: 'shell.tabMusic', icon: 'mdi:music-note' },
  { id: 'system', key: 'shell.tabSystem', icon: 'mdi:cog-outline' },
];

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

export function clockTime(now, language) {
  return now.toLocaleTimeString(language ?? undefined, { hour: '2-digit', minute: '2-digit' });
}

export function clockDate(now, language) {
  return now.toLocaleDateString(language ?? undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

/**
 * Build the app shell. `panels` is exposed so the card can place a tab's content
 * in the matching panel; tabs switch client-side and the chosen tab survives a
 * re-render of the card because the shell itself is rebuilt with the same view.
 */
export function createShell({
  hass,
  hestia = {},
  view = 'home',
  compact = false,
  onSelect,
} = {}) {
  let current = shellTabs.some((tab) => tab.id === view) ? view : 'home';
  const tabButtons = new Map();
  const panels = new Map();

  const greeting = h('h2', { class: 'greeting' });
  const time = h('span', { class: 'clock-time' });
  const date = h('span', { class: 'clock-date' });
  const weatherText = h('span', { class: 'weather-text' });
  const weatherInside = h('span', { class: 'weather-inside', hidden: true });
  const weatherChip = h(
    'div',
    { class: 'weather-chip', hidden: true },
    h('ha-icon', { icon: 'mdi:weather-partly-cloudy', 'aria-hidden': 'true' }),
    weatherText,
    weatherInside,
  );
  const clock = h('div', { class: 'clock' }, time, date);
  const header = h(
    'header',
    { class: 'app-header' },
    greeting,
    clock,
    weatherChip,
  );

  const fireAssist = () => {
    root.dispatchEvent(new CustomEvent('hass-action', {
      detail: { action: 'assist' },
      bubbles: true,
      composed: true,
    }));
  };
  const assistHeader = h(
    'button',
    { type: 'button', class: 'header-action', onclick: fireAssist },
    h('ha-icon', { icon: 'mdi:microphone', 'aria-hidden': 'true' }),
    h('span', { class: 'label' }),
  );
  header.append(assistHeader);

  const tablist = h('div', { class: 'rail-tabs', role: 'tablist' });
  for (const tab of shellTabs) {
    const button = h(
      'button',
      {
        type: 'button',
        class: 'rail-tab',
        role: 'tab',
        id: `hestia-tab-${tab.id}`,
        'aria-controls': `hestia-panel-${tab.id}`,
        onclick: () => select(tab.id),
      },
      h('ha-icon', { icon: tab.icon, 'aria-hidden': 'true' }),
      h('span', { class: 'label' }),
    );
    tabButtons.set(tab.id, button);
    tablist.append(button);
  }

  const order = shellTabs.map((tab) => tab.id);
  tablist.addEventListener('keydown', (event) => {
    const index = order.indexOf(current);
    let next;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % order.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index - 1 + order.length) % order.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = order.length - 1;
    else return;
    event.preventDefault();
    select(order[next]);
    tabButtons.get(order[next]).focus();
  });

  const assistRail = h(
    'button',
    { type: 'button', class: 'rail-action', onclick: fireAssist },
    h('ha-icon', { icon: 'mdi:microphone', 'aria-hidden': 'true' }),
    h('span', { class: 'label' }),
  );
  const rail = h(
    'nav',
    { class: 'rail' },
    tablist,
    h('div', { class: 'rail-actions' }, assistRail),
  );

  const panelsHost = h('div', { class: 'panels' });
  for (const tab of shellTabs) {
    const panel = h('section', {
      class: 'panel',
      role: 'tabpanel',
      tabindex: 0,
      id: `hestia-panel-${tab.id}`,
      'aria-labelledby': `hestia-tab-${tab.id}`,
    });
    panels.set(tab.id, panel);
    panelsHost.append(panel);
  }
  for (const tab of shellTabs) {
    if (tab.id !== 'house') {
      panels.get(tab.id).append(h('p', { class: 'placeholder' }));
    }
  }

  // The Home tab always has the day summary; the timeline module, when
  // configured, is added after it by the card.
  const homeSummary = createHomeSummary({ hass, hestia });
  const homeMoods = createMoods({ hass, hestia });
  panels.get('home').querySelector('.placeholder')?.remove();
  panels.get('home').append(homeSummary.root, homeMoods.root);

  // The Climate tab is built from every climate entity in the home, so it is
  // always mounted; a home with none shows its empty state.
  const climateTab = createClimateTab({ hass });
  panels.get('climate').querySelector('.placeholder')?.remove();
  panels.get('climate').append(climateTab.root);

  // The Music tab controls the one player chosen in the configuration; without
  // one it explains that nothing is set up.
  const musicTab = createMusicTab({ hass, hestia });
  panels.get('music').querySelector('.placeholder')?.remove();
  panels.get('music').append(musicTab.root);

  // The House tab's plan, when the configuration has one. The card keeps its
  // room overview below it until the room panel item replaces that list.
  const planView = hestia.plan && Array.isArray(hestia.rooms) && hestia.rooms.length
    ? createPlanView({ hass, plan: hestia.plan, rooms: hestia.rooms })
    : undefined;
  if (planView) panels.get('house').append(planView.root);

  // The shopping list and announcements share the Home tab; they mount below
  // the day summary and the moods, and stay hidden until configured.
  const homeTodo = createTodoList({ hass, hestia });
  const homeAnnouncements = createAnnouncements({ hass, hestia });
  panels.get('home').append(homeTodo.root, homeAnnouncements.root);

  // The System tab always shows automations and updates; its backup and
  // network sections appear only when matching entities are discovered.
  const systemTab = createSystemTab({ hass });
  panels.get('system').querySelector('.placeholder')?.remove();
  panels.get('system').append(systemTab.root);

  const root = h(
    'div',
    { class: 'app' },
    header,
    h('div', { class: 'app-body' }, rail, panelsHost),
  );

  // The Home tab's hero carries the greeting and date, so the header drops its
  // own copies there. The rail's Assist button is the single Assist on Home;
  // every other tab keeps the full header, including its Assist button.
  function showHeader(visible) {
    if (visible) {
      clock.replaceChildren(time, date);
      header.replaceChildren(greeting, clock, weatherChip, assistHeader);
      return;
    }
    greeting.remove();
    date.remove();
    assistHeader.remove();
  }

  function select(id) {
    if (!tabButtons.has(id)) return;
    current = id;
    onSelect?.(id);
    for (const [tabId, button] of tabButtons) {
      const active = tabId === id;
      if (active) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
      panels.get(tabId).hidden = !active;
    }
    showHeader(id !== 'home');
  }

  function updateLabels(nextHass) {
    tablist.setAttribute('aria-label', localize(nextHass, 'shell.sections'));
    rail.setAttribute('aria-label', localize(nextHass, 'shell.sections'));
    for (const tab of shellTabs) {
      const label = tabButtons.get(tab.id).querySelector('.label');
      label.textContent = localize(nextHass, tab.key);
    }
    for (const button of [assistHeader, assistRail]) {
      button.querySelector('.label').textContent = localize(nextHass, 'shell.assist');
      button.setAttribute('aria-label', localize(nextHass, 'shell.assist'));
    }
    weatherChip.setAttribute('aria-label', localize(nextHass, 'shell.weather'));
    for (const tab of shellTabs) {
      const placeholder = panels.get(tab.id).querySelector('.placeholder');
      if (placeholder) placeholder.textContent = localize(nextHass, 'shell.placeholder');
    }
  }

  function setCompact(value) {
    rail.classList.toggle('rail-compact', value);
    root.classList.toggle('app-compact', value);
  }

  function update(nextHass, now = new Date()) {
    const language = nextHass?.locale?.language;
    const name = greetingName(nextHass, hestia);
    greeting.textContent = name
      ? localize(nextHass, 'shell.greeting', { name })
      : localize(nextHass, 'shell.greetingNoName');
    time.textContent = clockTime(now, language);
    date.textContent = clockDate(now, language);

    const weather = nextHass?.states?.[hestia.weather];
    weatherChip.hidden = !weather;
    if (weather) {
      weatherText.textContent = formattedState(nextHass, weather) ?? '';
      const inside = insideTemperature(nextHass, hestia.rooms);
      weatherInside.hidden = !inside;
      weatherInside.textContent = inside
        ? localize(nextHass, 'shell.insideTemperature', {
          temperature: formattedState(nextHass, inside) ?? inside.state,
        })
        : '';
    } else {
      weatherText.textContent = '';
      weatherInside.hidden = true;
      weatherInside.textContent = '';
    }

    updateLabels(nextHass);
    homeSummary.update(nextHass, now);
    homeMoods.update(nextHass);
    climateTab.update(nextHass);
    musicTab.update(nextHass);
    planView?.update(nextHass);
    homeTodo.update(nextHass);
    homeAnnouncements.update(nextHass);
    systemTab.update(nextHass);
    select(current);
  }

  const shell = {
    root,
    rail,
    header,
    panels,
    tabButtons,
    get view() {
      return current;
    },
    select,
    update,
    setCompact,
    openRoom: (id, opener) => planView?.openRoom(id, opener),
    connect: () => homeTodo.connect(),
    disconnect: () => homeTodo.disconnect(),
    destroy: () => homeTodo.destroy(),
  };
  update(hass, new Date());
  setCompact(compact);
  return shell;
}
