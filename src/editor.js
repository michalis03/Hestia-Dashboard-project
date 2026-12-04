import { cardType, validateConfig, validateFloorplan } from './config.js';
import { discoverRooms } from './discovery.js';
import { localize } from './localize.js';
import { onboardingTag } from './onboarding.js';
import { createPlanEditor } from './plan-editor.js';

function button(label, action) {
  const control = document.createElement('button');
  control.type = 'button';
  control.textContent = label;
  control.addEventListener('click', action);
  return control;
}

const round = (value) => Math.round(value * 100) / 100;

export class HestiaEditor extends HTMLElement {
  #config;
  #hass;
  #status;
  #areas = new Map();
  #placing;
  #image = '';
  #wizard;

  setConfig(config) {
    this.#config = config;
    this.#render();
  }

  set hass(hass) {
    const first = !this.#hass;
    this.#hass = hass;
    if (this.#wizard) {
      this.#wizard.hass = hass;
      return;
    }
    if (first) this.#render();
  }

  #render() {
    if (!this.#config) return;
    this.replaceChildren();
    this.#wizard = undefined;

    // A card without a configuration starts in the same three-step wizard the
    // dashboard shows. The edit dialog owns the save, so the wizard's
    // `config-changed` is passed on unchanged; there is only one implementation
    // of the steps.
    if (this.#config.hestia === undefined) {
      if (!this.#hass) return;
      const wizard = document.createElement(onboardingTag);
      wizard.mode = 'editor';
      wizard.config = this.#config;
      wizard.addEventListener('config-changed', (event) => {
        event.stopPropagation();
        this.dispatchEvent(new CustomEvent('config-changed', {
          detail: event.detail,
          bubbles: true,
          composed: true,
        }));
      });
      wizard.hass = this.#hass;
      this.#wizard = wizard;
      this.append(wizard);
      return;
    }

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

    let savedFloorplan;
    try {
      savedFloorplan = this.#config.floorplan === undefined
        ? undefined
        : validateFloorplan(this.#config.floorplan, saved?.rooms ?? []);
    } catch (error) {
      this.#status.textContent = localize(this.#hass, 'editor.invalidConfig', { error: error.message });
      return;
    }
    this.#areas = new Map(Object.entries(savedFloorplan?.rooms ?? {}));
    this.#placing = undefined;
    this.#image = savedFloorplan?.image ?? '';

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

    const labels = new Map([...ordered.values()].map((room) => [room.id, room.label]));
    const placeButtons = new Map();
    const floorplan = document.createElement('div');
    floorplan.className = 'floorplan';
    const layoutHeading = document.createElement('h4');
    layoutHeading.textContent = localize(this.#hass, 'editor.floorplanTitle');
    const layoutGuidance = document.createElement('p');
    layoutGuidance.textContent = localize(this.#hass, 'editor.floorplanBody');
    const imageLabel = document.createElement('label');
    imageLabel.textContent = `${localize(this.#hass, 'editor.floorplanImageLabel')} `;
    const imageInput = document.createElement('input');
    imageInput.type = 'text';
    imageInput.value = this.#image;
    imageInput.placeholder = '/local/floorplan.png';
    imageInput.maxLength = 2048;
    imageLabel.append(imageInput);
    const hint = document.createElement('p');
    hint.className = 'floorplan-hint';
    hint.hidden = true;
    const preview = document.createElement('div');
    preview.className = 'floorplan-preview';
    preview.style.position = 'relative';
    preview.style.aspectRatio = '3 / 2';
    preview.style.background = 'var(--secondary-background-color, #f5f5f5)';
    preview.style.borderRadius = '8px';
    preview.style.overflow = 'hidden';
    const previewImage = document.createElement('img');
    previewImage.alt = '';
    previewImage.style.position = 'absolute';
    previewImage.style.inset = '0';
    previewImage.style.width = '100%';
    previewImage.style.height = '100%';
    previewImage.style.objectFit = 'contain';
    previewImage.addEventListener('load', () => {
      // Match the coordinate box to the image so placed areas are not offset
      // by letterboxing when the plan is not 3:2.
      if (previewImage.naturalWidth && previewImage.naturalHeight) {
        preview.style.aspectRatio = `${previewImage.naturalWidth} / ${previewImage.naturalHeight}`;
      }
    });
    if (this.#image) previewImage.src = this.#image;
    else previewImage.hidden = true;
    preview.append(previewImage);
    imageInput.addEventListener('input', () => {
      this.#image = imageInput.value.trim();
      if (this.#image) {
        preview.style.aspectRatio = '3 / 2';
        previewImage.src = this.#image;
        previewImage.hidden = false;
      } else {
        preview.style.aspectRatio = '3 / 2';
        previewImage.removeAttribute('src');
        previewImage.hidden = true;
      }
    });
    preview.addEventListener('click', (event) => {
      const roomId = this.#placing;
      if (!roomId) return;
      const rect = preview.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const width = 22;
      const height = 16;
      const x = ((event.clientX - rect.left) / rect.width) * 100;
      const y = ((event.clientY - rect.top) / rect.height) * 100;
      this.#areas.set(roomId, {
        x: round(Math.min(Math.max(x - width / 2, 0), 100 - width)),
        y: round(Math.min(Math.max(y - height / 2, 0), 100 - height)),
        width,
        height,
      });
      this.#placing = undefined;
      this.#drawFloorplan(preview, hint, placeButtons, labels);
    });
    floorplan.append(layoutHeading, layoutGuidance, imageLabel, hint, preview);

    const fields = document.createElement('div');
    fields.className = 'fields';
    this.append(button(localize(this.#hass, 'editor.refresh'), () => this.#render()), floorplan, fields);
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
      const place = button('⌖', () => {
        if (this.#areas.has(room.id)) this.#areas.delete(room.id);
        else this.#placing = room.id;
        this.#drawFloorplan(preview, hint, placeButtons, labels);
      });
      placeButtons.set(room.id, { button: place, label: room.label });
      controls.append(up, down, place);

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
    this.#drawFloorplan(preview, hint, placeButtons, labels);
    if (!offered.size) this.#status.textContent = localize(this.#hass, 'editor.noDevices');
    const moodEditor = this.#moodEditor(saved?.moods ?? []);
    this.append(moodEditor.root);
    if (saved?.rooms.length) {
      let planEditor;
      planEditor = createPlanEditor({
        hass: this.#hass,
        hestia: saved,
        plan: saved.plan,
        onSave: (plan) => {
          const hestia = validateConfig({ ...saved, plan });
          // Applying the room form afterwards must not drop the saved plan.
          saved.plan = hestia.plan;
          const next = { ...this.#config, type: cardType, hestia };
          this.#config = next;
          this.dispatchEvent(new CustomEvent('config-changed', {
            detail: { config: next },
            bubbles: true,
            composed: true,
          }));
        },
        onClose: () => planEditor.root.remove(),
      });
      this.append(planEditor.root);
    }
    this.append(button(localize(this.#hass, 'editor.apply'), () => {
      try {
        const rooms = [...fields.querySelectorAll('fieldset')]
          .map((group) => readRoom.get(group)())
          .filter(({ entities }) => entities.length);
        const candidate = { ...(saved ?? {}), version: 3, rooms };
        const moods = moodEditor.read();
        if (moods.length) candidate.moods = moods;
        else delete candidate.moods;
        const hestia = validateConfig(candidate);
        const imagePath = imageInput.value.trim();
        const areas = [...this.#areas.entries()]
          .filter(([id]) => rooms.some((room) => room.id === id));
        const next = { ...this.#config, type: cardType, hestia };
        if (imagePath || areas.length) {
          next.floorplan = validateFloorplan({
            ...(imagePath ? { image: imagePath } : {}),
            rooms: Object.fromEntries(areas),
          }, rooms);
        } else {
          delete next.floorplan;
        }
        this.#status.textContent = localize(this.#hass, 'editor.applied');
        this.dispatchEvent(new CustomEvent('config-changed', {
          detail: { config: next },
          bubbles: true,
          composed: true,
        }));
      } catch (error) {
        this.#status.textContent = error.message;
      }
    }));
  }

  // Moods are part of the v3 app settings. Rows are edited in place, so adding
  // or removing one does not discard unapplied room changes.
  #moodEditor(initial) {
    const entries = [];
    const list = document.createElement('div');
    list.className = 'mood-list';
    const addRow = (mood) => {
      entries.push(mood);
      const name = document.createElement('input');
      name.type = 'text';
      name.maxLength = 100;
      name.value = mood.name;
      name.setAttribute('aria-label', localize(this.#hass, 'onboarding.moodName'));
      name.addEventListener('input', () => { mood.name = name.value; });

      const icon = document.createElement('input');
      icon.type = 'text';
      icon.value = mood.icon;
      icon.maxLength = 50;
      icon.placeholder = 'mdi:star';
      icon.setAttribute('aria-label', localize(this.#hass, 'onboarding.moodIcon'));
      icon.addEventListener('input', () => { mood.icon = icon.value; });

      const colour = document.createElement('input');
      colour.type = 'color';
      colour.value = mood.colour;
      colour.setAttribute('aria-label', localize(this.#hass, 'onboarding.moodColour'));
      colour.addEventListener('input', () => { mood.colour = colour.value; });

      const mode = document.createElement('select');
      mode.setAttribute('aria-label', localize(this.#hass, 'onboarding.moodValue'));
      for (const [value, key] of [['service', 'onboarding.moodService'], ['script', 'onboarding.moodScript']]) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = localize(this.#hass, key);
        mode.append(option);
      }
      mode.value = mood.mode;
      mode.addEventListener('change', () => { mood.mode = mode.value; });

      const value = document.createElement('input');
      value.type = 'text';
      value.value = mood.value;
      value.setAttribute('aria-label', localize(this.#hass, 'onboarding.moodValue'));
      value.addEventListener('input', () => { mood.value = value.value; });

      const confirm = document.createElement('input');
      confirm.type = 'checkbox';
      confirm.checked = mood.confirm === true;
      confirm.addEventListener('change', () => { mood.confirm = confirm.checked; });
      const confirmLabel = document.createElement('label');
      confirmLabel.append(confirm, document.createTextNode(localize(this.#hass, 'onboarding.moodConfirm')));

      const remove = button(localize(this.#hass, 'onboarding.removeMood'), () => {
        const index = entries.indexOf(mood);
        if (index >= 0) entries.splice(index, 1);
        row.remove();
      });

      const row = document.createElement('div');
      row.className = 'mood-row';
      row.append(name, icon, colour, mode, value, confirmLabel, remove);
      list.append(row);
    };

    for (const mood of initial) {
      addRow({
        name: mood.name,
        icon: mood.icon,
        colour: mood.colour,
        mode: mood.script ? 'script' : 'service',
        value: mood.script ?? mood.service ?? '',
        confirm: mood.confirm === true,
      });
    }

    const add = button(localize(this.#hass, 'onboarding.addMood'), () => {
      addRow({
        name: '', icon: 'mdi:star', colour: '#a33d12', mode: 'service', value: '', confirm: false,
      });
    });
    const heading = document.createElement('h4');
    heading.textContent = localize(this.#hass, 'onboarding.moods');
    const root = document.createElement('section');
    root.className = 'moods';
    root.append(heading, list, add);

    return {
      root,
      read: () => entries
        .map((mood) => {
          const name = mood.name.trim();
          const value = mood.value.trim();
          if (!name || !value) return undefined;
          const next = { name, icon: mood.icon.trim(), colour: mood.colour };
          if (mood.mode === 'script') next.script = value;
          else next.service = value;
          if (mood.confirm) next.confirm = true;
          return next;
        })
        .filter(Boolean),
    };
  }

  #drawFloorplan(preview, hint, placeButtons, labels) {
    for (const box of [...preview.querySelectorAll('.floorplan-room')]) box.remove();
    for (const [id, area] of this.#areas) {
      const box = document.createElement('div');
      box.className = 'floorplan-room';
      box.style.position = 'absolute';
      box.style.left = `${area.x}%`;
      box.style.top = `${area.y}%`;
      box.style.width = `${area.width}%`;
      box.style.height = `${area.height}%`;
      box.style.display = 'grid';
      box.style.placeItems = 'center';
      box.style.border = '1px solid var(--primary-color, #03a9f4)';
      box.style.borderRadius = '6px';
      box.style.background = 'color-mix(in srgb, var(--primary-color, #03a9f4) 20%, transparent)';
      box.style.fontSize = '0.75rem';
      box.style.overflow = 'hidden';
      box.textContent = labels.get(id) ?? id;
      preview.append(box);
    }
    for (const [id, { button: place, label }] of placeButtons) {
      const placed = this.#areas.has(id);
      place.textContent = placed ? '✕' : '⌖';
      place.setAttribute('aria-label', localize(
        this.#hass,
        placed ? 'editor.removeFromPlan' : 'editor.placeOnPlan',
        { room: label },
      ));
    }
    if (this.#placing) {
      hint.textContent = localize(this.#hass, 'editor.placeHint', {
        room: labels.get(this.#placing) ?? this.#placing,
      });
      hint.hidden = false;
    } else {
      hint.textContent = '';
      hint.hidden = true;
    }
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
