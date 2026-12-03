import { cardType, validateConfig } from './config.js';
import { discoverRooms } from './discovery.js';
import { h } from './dom.js';
import { localize } from './localize.js';

export const onboardingTag = 'hestia-community-onboarding';
export const onboardingSteps = 4;

const themeIds = ['sky', 'device', 'daylight', 'dusk', 'midnight', 'aegean', 'olive', 'graphite'];

const settingsStyles = `
  .settings { display: grid; gap: 10px; }
  .settings-row { display: grid; gap: 4px; }
  .settings-group { display: grid; gap: 8px; }
  .settings-group h3 { margin: 0; font-size: 0.95rem; font-weight: 500; }
  select, textarea { box-sizing: border-box; width: 100%; padding: 4px 6px; color: var(--hestia-text, var(--primary-text-color, #212121)); background: var(--hestia-background, var(--card-background-color, #fff)); border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 6px; font: inherit; }
  .mood-list { display: grid; gap: 8px; }
  .mood-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .mood-row input[type="text"], .mood-row select { flex: 1 1 8rem; width: auto; }
  .mood-row input[type="color"] { width: 2.5rem; padding: 0; }
  .mood-confirm { display: inline-flex; align-items: center; gap: 4px; }
  .mood-confirm input { margin: 0; }
`;

function element(tagName, text) {
  const node = document.createElement(tagName);
  node.textContent = text;
  return node;
}

function button(label, action, className) {
  const control = document.createElement('button');
  control.type = 'button';
  control.textContent = label;
  if (className) control.className = className;
  control.addEventListener('click', action);
  return control;
}

function entityOptions(hass, domains, noneLabel) {
  const options = [{ value: '', label: noneLabel }];
  const ids = Object.keys(hass?.states ?? {})
    .filter((id) => domains.includes(id.split('.')[0]))
    .sort();
  for (const id of ids) {
    const name = hass.states[id]?.attributes?.friendly_name;
    options.push({ value: id, label: name ? `${name} (${id})` : id });
  }
  return options;
}

function selection(options, current, onChange) {
  const select = h('select', { onchange: (event) => onChange(event.target.value) });
  for (const option of options) {
    select.append(h('option', { value: option.value }, option.label));
  }
  select.value = current;
  return select;
}

function textField(value, onInput, type = 'text') {
  const input = h('input', { type, value });
  input.addEventListener('input', () => onInput(input.value));
  return input;
}

function field(labelText, control) {
  return h('label', { class: 'settings-row' }, h('span', {}, labelText), control);
}

export class HestiaOnboarding extends HTMLElement {
  // The card's configuration, kept so the saved result keeps unrelated keys.
  #configSource;
  // `editor` runs inside the card editor, where the edit dialog owns the save
  // and a `config-changed` event is enough. `card` runs on the dashboard itself.
  mode = 'card';
  // Provided by the card for an administrator. It writes the setup to the
  // dashboard and resolves to `{ ok, config }`. Without it this wizard never
  // writes anything, so a non-admin cannot trigger a save.
  save;

  #hass;
  #rooms;
  #step = 1;
  #selected = new Set();
  #devices = new Map();
  #names = new Map();
  #order = [];
  #status;
  #settingsHydrated = false;
  #prefilled = false;
  #settings = {
    weather: '',
    theme: '',
    shoppingList: '',
    mediaPlayer: '',
    announcementTarget: '',
    announcementPhrases: '',
    watchList: '',
    houseEmpty: '',
    presencePerson: '',
    presenceUser: '',
    moods: [],
  };

  set config(value) {
    this.#configSource = value;
    this.#settingsHydrated = false;
  }

  get config() {
    return this.#configSource;
  }

  set hass(hass) {
    const first = !this.#hass;
    this.#hass = hass;
    // Home Assistant can deliver hass before the area and entity registries are
    // populated, so keep rendering until discovery has usable rooms. Once rooms
    // exist, later hass updates must not reset the wizard's selections.
    if (first || !this.#rooms?.length) this.#render();
  }

  #render() {
    this.replaceChildren();
    this.append(h('style', {}, settingsStyles));
    if (!this.#hass) return;
    // The editor's dialog owns the save and works for every user. On the
    // dashboard only an administrator can write the configuration back.
    if (this.mode !== 'editor' && this.#hass.user?.is_admin !== true) {
      this.append(
        element('h2', localize(this.#hass, 'editor.title')),
        element('p', localize(this.#hass, 'onboarding.adminOnly')),
      );
      return;
    }

    if (!this.#settingsHydrated) {
      this.#hydrate();
      this.#defaultPresenceUser();
      this.#settingsHydrated = true;
    }
    if (!this.#rooms?.length) {
      this.#rooms = this.#savedRooms();
      if (!this.#rooms.length) {
        this.#rooms = discoverRooms(this.#hass)
          .filter((room) => room.id !== 'unassigned' && room.entities.length)
          .map((room) => ({ ...room, entities: [...room.entities] }));
      }
    }

    const step = element('p', localize(this.#hass, 'onboarding.step', {
      step: this.#step,
      total: onboardingSteps,
    }));
    step.className = 'step';
    this.#status = element('p', '');
    this.#status.setAttribute('role', 'status');
    this.append(step);
    if (this.#step === 1) this.#renderRooms();
    else if (this.#step === 2) this.#renderDevices();
    else if (this.#step === 3) this.#renderOrder();
    else this.#renderSettings();
    this.append(this.#status);
  }

  #hydrate() {
    const hestia = this.#configSource?.hestia;
    if (!hestia) return;
    for (const key of ['weather', 'theme', 'shoppingList', 'mediaPlayer', 'houseEmpty']) {
      if (typeof hestia[key] === 'string') this.#settings[key] = hestia[key];
    }
    if (hestia.announcements) {
      this.#settings.announcementTarget = hestia.announcements.target ?? '';
      this.#settings.announcementPhrases = (hestia.announcements.phrases ?? []).join('\n');
    }
    this.#settings.watchList = (hestia.watchList ?? []).join(', ');
    if (hestia.presence) {
      this.#settings.presencePerson = hestia.presence.person ?? '';
      this.#settings.presenceUser = hestia.presence.user ?? '';
    }
    this.#settings.moods = (hestia.moods ?? []).map((mood) => ({
      name: mood.name,
      icon: mood.icon,
      colour: mood.colour,
      mode: mood.script ? 'script' : 'service',
      value: mood.script ?? mood.service ?? '',
      confirm: mood.confirm === true,
    }));
  }

  #defaultPresenceUser() {
    if (!this.#settings.presenceUser) {
      this.#settings.presenceUser = this.#hass?.user?.name ?? '';
    }
  }

  #savedRooms() {
    const rooms = this.#configSource?.hestia?.rooms ?? [];
    return rooms.map((room) => ({
      id: room.id,
      label: room.label,
      icon: room.icon,
      entities: (room.entities ?? []).map((id) => ({
        id,
        label: this.#hass?.states?.[id]?.attributes?.friendly_name ?? id,
      })),
    })).filter((room) => room.entities.length);
  }

  #renderRooms() {
    this.append(
      element('h2', localize(this.#hass, 'onboarding.roomsTitle')),
      element('p', localize(this.#hass, 'onboarding.roomsBody')),
    );
    if (!this.#rooms.length) {
      this.append(element('p', localize(this.#hass, 'onboarding.noAreas')));
      return;
    }
    if (!this.#prefilled && this.#configSource?.hestia?.rooms?.length) {
      for (const room of this.#rooms) this.#select(room);
      this.#prefilled = true;
    }

    const actions = document.createElement('div');
    actions.className = 'actions';
    const next = button(localize(this.#hass, 'onboarding.next'), () => {
      this.#step = 2;
      this.#render();
    }, 'primary');
    next.disabled = this.#selected.size === 0;
    actions.append(next);

    const list = document.createElement('div');
    list.className = 'list';
    for (const room of this.#rooms) {
      const row = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = this.#selected.has(room.id);
      box.addEventListener('change', () => {
        if (box.checked) this.#select(room);
        else this.#unselect(room.id);
        next.disabled = this.#selected.size === 0;
      });
      row.append(box, document.createTextNode(room.label));
      list.append(row);
    }
    this.append(list, actions);
  }

  #renderDevices() {
    this.append(
      element('h2', localize(this.#hass, 'onboarding.devicesTitle')),
      element('p', localize(this.#hass, 'onboarding.devicesBody')),
    );
    for (const room of this.#orderedRooms()) {
      const group = document.createElement('fieldset');
      group.append(element('legend', room.label));
      for (const entity of room.entities) {
        const row = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = this.#devices.get(room.id)?.has(entity.id) ?? false;
        box.addEventListener('change', () => {
          const selected = this.#devices.get(room.id) ?? new Set();
          if (box.checked) selected.add(entity.id);
          else selected.delete(entity.id);
          this.#devices.set(room.id, selected);
        });
        row.append(box, document.createTextNode(entity.label));
        group.append(row);
      }
      this.append(group);
    }

    const actions = document.createElement('div');
    actions.className = 'actions';
    actions.append(
      button(localize(this.#hass, 'onboarding.back'), () => {
        this.#step = 1;
        this.#render();
      }),
      button(localize(this.#hass, 'onboarding.next'), () => {
        this.#step = 3;
        this.#render();
      }, 'primary'),
    );
    this.append(actions);
  }

  #renderOrder() {
    this.append(
      element('h2', localize(this.#hass, 'onboarding.orderTitle')),
      element('p', localize(this.#hass, 'onboarding.orderBody')),
    );
    const list = document.createElement('div');
    list.className = 'list';
    this.#orderedRooms().forEach((room, index) => {
      const row = document.createElement('div');
      row.className = 'order-row';
      const name = document.createElement('input');
      name.type = 'text';
      name.maxLength = 100;
      name.value = this.#names.get(room.id) ?? room.label;
      name.setAttribute('aria-label', localize(this.#hass, 'editor.roomNameLabel', { room: room.label }));
      name.addEventListener('input', () => this.#names.set(room.id, name.value));
      const up = button('↑', () => this.#move(index, -1));
      up.setAttribute('aria-label', localize(this.#hass, 'onboarding.moveUp', { room: room.label }));
      up.disabled = index === 0;
      const down = button('↓', () => this.#move(index, 1));
      down.setAttribute('aria-label', localize(this.#hass, 'onboarding.moveDown', { room: room.label }));
      down.disabled = index === this.#order.length - 1;
      row.append(name, up, down);
      list.append(row);
    });
    this.append(list);

    const actions = document.createElement('div');
    actions.className = 'actions';
    actions.append(
      button(localize(this.#hass, 'onboarding.back'), () => {
        this.#step = 2;
        this.#render();
      }),
      button(localize(this.#hass, 'onboarding.next'), () => {
        this.#step = 4;
        this.#render();
      }, 'primary'),
    );
    this.append(actions);
  }

  #renderSettings() {
    const settings = this.#settings;
    const none = localize(this.#hass, 'onboarding.none');
    this.append(
      element('h2', localize(this.#hass, 'onboarding.settingsTitle')),
      element('p', localize(this.#hass, 'onboarding.settingsBody')),
    );

    const themeOptions = [
      { value: '', label: none },
      ...themeIds.map((id) => ({ value: id, label: localize(this.#hass, `theme.${id}`) })),
    ];
    const groups = [
      field(localize(this.#hass, 'onboarding.weather'), selection(
        entityOptions(this.#hass, ['weather'], none),
        settings.weather,
        (value) => { settings.weather = value; },
      )),
      field(localize(this.#hass, 'onboarding.theme'), selection(
        themeOptions,
        settings.theme,
        (value) => { settings.theme = value; },
      )),
      field(localize(this.#hass, 'onboarding.shoppingList'), selection(
        entityOptions(this.#hass, ['todo'], none),
        settings.shoppingList,
        (value) => { settings.shoppingList = value; },
      )),
      field(localize(this.#hass, 'onboarding.mediaPlayer'), selection(
        entityOptions(this.#hass, ['media_player'], none),
        settings.mediaPlayer,
        (value) => { settings.mediaPlayer = value; },
      )),
      field(localize(this.#hass, 'onboarding.houseEmpty'), selection(
        entityOptions(this.#hass, ['input_boolean', 'switch', 'binary_sensor'], none),
        settings.houseEmpty,
        (value) => { settings.houseEmpty = value; },
      )),
    ];

    const phrases = h('textarea', { rows: '3', 'aria-label': localize(this.#hass, 'onboarding.announcementsPhrases') });
    phrases.value = settings.announcementPhrases;
    phrases.addEventListener('input', () => { settings.announcementPhrases = phrases.value; });
    groups.push(
      field(localize(this.#hass, 'onboarding.announcementsTarget'), textField(
        settings.announcementTarget,
        (value) => { settings.announcementTarget = value; },
      )),
      field(localize(this.#hass, 'onboarding.announcementsPhrases'), phrases),
      field(localize(this.#hass, 'onboarding.watchList'), textField(
        settings.watchList,
        (value) => { settings.watchList = value; },
      )),
    );

    const moods = h('div', { class: 'mood-list' });
    settings.moods.forEach((mood, index) => moods.append(this.#renderMood(mood, index)));
    const addMood = h('button', {
      type: 'button',
      class: 'secondary',
      onclick: () => {
        settings.moods.push({
          name: '', icon: 'mdi:star', colour: '#a33d12', mode: 'service', value: '', confirm: false,
        });
        this.#render();
      },
    }, localize(this.#hass, 'onboarding.addMood'));
    groups.push(
      h('div', { class: 'settings-group' },
        h('h3', {}, localize(this.#hass, 'onboarding.moods')),
        moods,
        addMood),
    );

    const people = entityOptions(this.#hass, ['person'], none);
    groups.push(field(localize(this.#hass, 'onboarding.presencePerson'), selection(
      people,
      settings.presencePerson,
      (value) => { settings.presencePerson = value; },
    )));
    groups.push(field(localize(this.#hass, 'onboarding.presenceUser'), textField(
      settings.presenceUser || this.#hass?.user?.name || '',
      (value) => { settings.presenceUser = value; },
    )));

    const actions = h('div', { class: 'actions' },
      button(localize(this.#hass, 'onboarding.back'), () => {
        this.#step = 3;
        this.#render();
      }),
      button(localize(this.#hass, 'onboarding.finish'), (event) => this.#finish(event.currentTarget), 'primary'));

    this.append(h('div', { class: 'settings' }, ...groups), actions);
  }

  #renderMood(mood, index) {
    const update = () => { this.#settings.moods[index] = mood; };
    const name = h('input', { type: 'text', maxlength: '100', 'aria-label': localize(this.#hass, 'onboarding.moodName') });
    name.value = mood.name;
    name.addEventListener('input', () => { mood.name = name.value; update(); });
    const icon = h('input', { type: 'text', 'aria-label': localize(this.#hass, 'onboarding.moodIcon') });
    icon.value = mood.icon;
    icon.addEventListener('input', () => { mood.icon = icon.value; update(); });
    const colour = h('input', { type: 'color', 'aria-label': localize(this.#hass, 'onboarding.moodColour') });
    colour.value = mood.colour;
    colour.addEventListener('input', () => { mood.colour = colour.value; update(); });
    const mode = selection([
      { value: 'service', label: localize(this.#hass, 'onboarding.moodService') },
      { value: 'script', label: localize(this.#hass, 'onboarding.moodScript') },
    ], mood.mode, (value) => { mood.mode = value; update(); });
    const value = h('input', { type: 'text', 'aria-label': localize(this.#hass, 'onboarding.moodValue') });
    value.value = mood.value;
    value.addEventListener('input', () => { mood.value = value.value; update(); });
    const confirm = h('input', { type: 'checkbox' });
    confirm.checked = mood.confirm;
    confirm.addEventListener('change', () => { mood.confirm = confirm.checked; update(); });
    const remove = button(localize(this.#hass, 'onboarding.removeMood'), () => {
      this.#settings.moods.splice(index, 1);
      this.#render();
    });
    return h('div', { class: 'mood-row' },
      name, icon, colour,
      mode, value,
      h('label', { class: 'mood-confirm' }, confirm, h('span', {}, localize(this.#hass, 'onboarding.moodConfirm'))),
      remove);
  }

  #settingsConfig(rooms) {
    const settings = this.#settings;
    const hestia = { ...(this.#configSource?.hestia ?? {}), version: 3, rooms };
    for (const key of ['weather', 'theme', 'shoppingList', 'mediaPlayer', 'houseEmpty']) {
      if (settings[key]) hestia[key] = settings[key];
      else delete hestia[key];
    }

    const target = settings.announcementTarget.trim();
    if (target) {
      const phrases = settings.announcementPhrases
        .split('\n')
        .map((phrase) => phrase.trim())
        .filter(Boolean);
      hestia.announcements = phrases.length ? { target, phrases } : { target };
    } else {
      delete hestia.announcements;
    }

    const moods = settings.moods
      .map((mood) => ({
        name: mood.name.trim(),
        icon: mood.icon.trim(),
        colour: mood.colour,
        mode: mood.mode,
        value: mood.value.trim(),
        confirm: mood.confirm === true,
      }))
      .filter((mood) => mood.name || mood.value)
      .map((mood) => {
        const next = {
          name: mood.name, icon: mood.icon, colour: mood.colour,
        };
        if (mood.mode === 'script') next.script = mood.value;
        else next.service = mood.value;
        if (mood.confirm) next.confirm = true;
        return next;
      });
    if (moods.length) hestia.moods = moods;
    else delete hestia.moods;

    const watchList = [...new Set(settings.watchList
      .split(/[\s,]+/)
      .map((id) => id.trim())
      .filter(Boolean))];
    if (watchList.length) hestia.watchList = watchList;
    else delete hestia.watchList;

    if (settings.presencePerson && settings.presenceUser.trim()) {
      hestia.presence = {
        person: settings.presencePerson,
        user: settings.presenceUser.trim(),
      };
    } else {
      delete hestia.presence;
    }

    return hestia;
  }

  #orderedRooms() {
    return this.#order
      .map((id) => this.#rooms.find((room) => room.id === id))
      .filter(Boolean);
  }

  #select(room) {
    this.#selected.add(room.id);
    this.#names.set(room.id, room.label);
    this.#devices.set(room.id, new Set(room.entities.map((entity) => entity.id)));
    this.#order.push(room.id);
  }

  #unselect(id) {
    this.#selected.delete(id);
    this.#names.delete(id);
    this.#devices.delete(id);
    this.#order = this.#order.filter((entry) => entry !== id);
  }

  #move(index, direction) {
    const target = index + direction;
    if (target < 0 || target >= this.#order.length) return;
    [this.#order[index], this.#order[target]] = [this.#order[target], this.#order[index]];
    this.#render();
  }

  async #finish(trigger) {
    const rooms = this.#orderedRooms()
      .map((room) => {
        const selected = this.#devices.get(room.id) ?? new Set();
        const saved = {
          id: room.id,
          label: (this.#names.get(room.id) ?? room.label).trim() || room.label,
          entities: room.entities.filter((entity) => selected.has(entity.id)).map((entity) => entity.id),
        };
        if (room.icon) saved.icon = room.icon;
        return saved;
      })
      .filter((room) => room.entities.length);
    if (!rooms.length) {
      this.#status.textContent = localize(this.#hass, 'onboarding.noDevicesSelected');
      return;
    }

    let hestia;
    try {
      hestia = validateConfig(this.#settingsConfig(rooms));
    } catch (error) {
      this.#status.textContent = error.message;
      return;
    }
    const next = { ...(this.#configSource ?? {}), type: cardType, hestia };

    // In the editor the surrounding dialog owns the save, so hand it the
    // configuration and let its normal Save button store it.
    if (this.mode === 'editor') {
      this.#status.textContent = localize(this.#hass, 'editor.applied');
      this.dispatchEvent(new CustomEvent('config-changed', {
        detail: { config: next },
        bubbles: true,
        composed: true,
      }));
      return;
    }

    // On the dashboard the card writes the configuration back itself, and only
    // when the card supplied a save function. Anything else must not claim the
    // setup was stored.
    if (typeof this.save !== 'function') {
      this.#status.textContent = localize(this.#hass, 'onboarding.applied');
      return;
    }

    trigger.disabled = true;
    this.#status.textContent = localize(this.#hass, 'onboarding.saving');
    let result;
    try {
      result = await this.save(next);
    } catch {
      result = { ok: false };
    }
    if (result?.ok) {
      this.#status.textContent = localize(this.#hass, 'onboarding.saved');
    } else {
      this.#status.textContent = localize(this.#hass, 'onboarding.applied');
    }
    trigger.disabled = false;
  }
}

if (!customElements.get(onboardingTag)) customElements.define(onboardingTag, HestiaOnboarding);
