import { cardType, validateConfig } from './config.js';
import { discoverRooms } from './discovery.js';
import { localize } from './localize.js';

export const onboardingTag = 'hestia-community-onboarding';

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

export class HestiaOnboarding extends HTMLElement {
  // The card's configuration, kept so the saved result keeps unrelated keys.
  config;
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

    if (!this.#rooms?.length) {
      this.#rooms = discoverRooms(this.#hass)
        .filter((room) => room.id !== 'unassigned' && room.entities.length)
        .map((room) => ({ ...room, entities: [...room.entities] }));
    }

    const step = element('p', localize(this.#hass, 'onboarding.step', { step: this.#step }));
    step.className = 'step';
    this.#status = element('p', '');
    this.#status.setAttribute('role', 'status');
    this.append(step);
    if (this.#step === 1) this.#renderRooms();
    else if (this.#step === 2) this.#renderDevices();
    else this.#renderOrder();
    this.append(this.#status);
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
      button(localize(this.#hass, 'onboarding.finish'), (event) => this.#finish(event.currentTarget), 'primary'),
    );
    this.append(actions);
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
        return {
          id: room.id,
          label: (this.#names.get(room.id) ?? room.label).trim() || room.label,
          entities: room.entities.filter((entity) => selected.has(entity.id)).map((entity) => entity.id),
        };
      })
      .filter((room) => room.entities.length);
    if (!rooms.length) {
      this.#status.textContent = localize(this.#hass, 'onboarding.noDevicesSelected');
      return;
    }

    let hestia;
    try {
      hestia = validateConfig({ version: 1, rooms });
    } catch (error) {
      this.#status.textContent = error.message;
      return;
    }
    const next = { ...(this.config ?? {}), type: cardType, hestia };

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
