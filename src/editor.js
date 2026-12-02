import { cardType, validateConfig } from './config.js';
import { discoverRooms } from './discovery.js';
import { localize } from './localize.js';

function button(label, action) {
  const control = document.createElement('button');
  control.type = 'button';
  control.textContent = label;
  control.addEventListener('click', action);
  return control;
}

export class HestiaEditor extends HTMLElement {
  #config;
  #hass;
  #status;

  setConfig(config) {
    this.#config = config;
    this.#render();
  }

  set hass(hass) {
    const first = !this.#hass;
    this.#hass = hass;
    if (first) this.#render();
  }

  #render() {
    if (!this.#config) return;
    this.replaceChildren();

    const heading = document.createElement('h3');
    heading.textContent = localize(this.#hass, 'editor.title');
    const guidance = document.createElement('p');
    guidance.textContent = localize(this.#hass, 'editor.guidance');
    this.#status = document.createElement('p');
    this.#status.setAttribute('role', 'status');
    this.append(heading, guidance, this.#status);
    if (!this.#hass) return;

    let saved;
    try {
      saved = this.#config.hestia === undefined ? undefined : validateConfig(this.#config.hestia);
    } catch (error) {
      this.#status.textContent = localize(this.#hass, 'editor.invalidConfig', { error: error.message });
      return;
    }

    const discovered = discoverRooms(this.#hass);
    const previous = new Map(saved?.rooms.map((room) => [room.id, room]));
    const assigned = new Set(saved?.rooms.flatMap((room) => room.entities));
    const offered = new Map(discovered.map((room) => [room.id, {
      ...room,
      entities: room.entities.filter((entity) => !assigned.has(entity.id)),
    }]));
    for (const room of previous.values()) {
      const candidates = offered.get(room.id)?.entities ?? [];
      const savedEntities = room.entities.map((id) => ({
        id, label: this.#hass.states?.[id]?.attributes?.friendly_name ?? id,
      }));
      offered.set(room.id, { ...room, entities: [...savedEntities, ...candidates] });
    }

    // Rooms keep the saved order, then any newly discovered rooms follow.
    const ordered = new Map();
    for (const room of saved?.rooms ?? []) {
      if (offered.has(room.id)) ordered.set(room.id, offered.get(room.id));
    }
    for (const [id, room] of offered) {
      if (!ordered.has(id)) ordered.set(id, room);
    }

    const fields = document.createElement('div');
    fields.className = 'fields';
    this.append(button(localize(this.#hass, 'editor.refresh'), () => this.#render()), fields);
    const readRoom = new Map();
    for (const room of ordered.values()) {
      const group = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = room.label;
      group.append(legend);

      const controls = document.createElement('div');
      controls.className = 'room-controls';
      const up = button('↑', () => this.#moveRoom(group, -1));
      up.setAttribute('aria-label', localize(this.#hass, 'editor.moveUp', { room: room.label }));
      const down = button('↓', () => this.#moveRoom(group, 1));
      down.setAttribute('aria-label', localize(this.#hass, 'editor.moveDown', { room: room.label }));
      controls.append(up, down);

      const name = document.createElement('input');
      name.type = 'text';
      name.value = previous.get(room.id)?.label ?? room.label;
      name.maxLength = 100;
      name.setAttribute('aria-label', localize(this.#hass, 'editor.roomNameLabel', { room: room.label }));

      const icon = document.createElement('input');
      icon.type = 'text';
      icon.value = previous.get(room.id)?.icon ?? '';
      icon.maxLength = 50;
      icon.placeholder = 'mdi:home';
      icon.setAttribute('aria-label', localize(this.#hass, 'editor.roomIconLabel', { room: room.label }));

      group.append(controls, name, icon);
      const choices = room.entities.map((entity) => {
        const row = document.createElement('label');
        row.style.display = 'block';
        const selected = document.createElement('input');
        selected.type = 'checkbox';
        selected.checked = assigned.has(entity.id);
        row.append(selected, document.createTextNode(entity.label));
        group.append(row);
        return { id: entity.id, selected };
      });
      fields.append(group);
      readRoom.set(group, () => {
        const chosenIcon = icon.value.trim();
        return {
          id: room.id,
          label: name.value.trim(),
          entities: choices.filter(({ selected }) => selected.checked).map(({ id }) => id),
          ...(chosenIcon ? { icon: chosenIcon } : {}),
        };
      });
    }
    this.#updateMoveButtons(fields);
    if (!offered.size) this.#status.textContent = localize(this.#hass, 'editor.noDevices');
    this.append(button(localize(this.#hass, 'editor.apply'), () => {
      try {
        const rooms = [...fields.querySelectorAll('fieldset')]
          .map((group) => readRoom.get(group)())
          .filter(({ entities }) => entities.length);
        const hestia = validateConfig({ version: 2, rooms });
        this.#status.textContent = localize(this.#hass, 'editor.applied');
        this.dispatchEvent(new CustomEvent('config-changed', {
          detail: { config: { ...this.#config, type: cardType, hestia } },
          bubbles: true,
          composed: true,
        }));
      } catch (error) {
        this.#status.textContent = error.message;
      }
    }));
  }

  // Moving a fieldset keeps every input value, so unapplied edits survive.
  #moveRoom(group, direction) {
    const parent = group.parentElement;
    const siblings = [...parent.children];
    const index = siblings.indexOf(group);
    const target = index + direction;
    if (target < 0 || target >= siblings.length) return;
    if (direction < 0) parent.insertBefore(group, siblings[target]);
    else parent.insertBefore(siblings[target], group);
    this.#updateMoveButtons(parent);
  }

  #updateMoveButtons(parent) {
    const groups = [...parent.querySelectorAll('fieldset')];
    groups.forEach((group, index) => {
      const [up, down] = group.querySelectorAll('.room-controls button');
      up.disabled = index === 0;
      down.disabled = index === groups.length - 1;
    });
  }
}
