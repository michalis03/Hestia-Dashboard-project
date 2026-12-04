// The plan editor: draw rooms as polygons, join walls, place and move devices,
// doors and fixtures. Every change is clamped into the 0–100 viewbox and the
// last twenty structural changes can be undone.
import { validateConfig } from './config.js';
import { h } from './dom.js';
import { localize } from './localize.js';

const undoLimit = 20;
const wallSnap = 6;
// Pointer placements land on a whole-percent grid, so a saved plan stays tidy
// and drawn corners line up.
const grid = 1;

const styles = `
  .plan-editor { --hestia-plan-editor-max: calc(100vh - 16rem); display: grid; gap: 10px; padding: 12px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: var(--hestia-radius, 10px); background: var(--hestia-background, var(--card-background-color, #fff)); }
  .plan-editor-toolbar { position: sticky; top: 0; z-index: 2; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding-block: 6px; background: var(--hestia-background, var(--card-background-color, #fff)); }
  .plan-editor-toolbar button { padding: 6px 10px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 8px; background: var(--hestia-surface, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); cursor: pointer; }
  .plan-editor-toolbar button[aria-pressed="true"] { background: var(--hestia-accent, var(--primary-color, #03a9f4)); color: var(--hestia-accent-text, #fff); }
  .plan-editor-toolbar select, .plan-editor-toolbar input { box-sizing: border-box; padding: 4px 6px; color: var(--hestia-text, var(--primary-text-color, #212121)); background: var(--hestia-surface, var(--card-background-color, #fff)); border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 6px; font: inherit; }
  .plan-editor-canvas { display: block; width: min(100%, var(--hestia-plan-editor-max)); max-height: var(--hestia-plan-editor-max); height: auto; margin-inline: auto; aspect-ratio: 1 / 1; border-radius: 8px; background: var(--hestia-surface, var(--secondary-background-color, #f5f5f5)); touch-action: none; }
  .plan-editor-room { fill: color-mix(in srgb, var(--hestia-surface, #f5f5f5) 80%, transparent); stroke: var(--hestia-border, #ddd); stroke-width: 0.6; }
  .plan-editor-draft { fill: none; stroke: var(--hestia-accent, #03a9f4); stroke-width: 0.8; stroke-dasharray: 1.5 1.5; }
  .plan-editor-point { fill: var(--hestia-accent, #03a9f4); }
  .plan-editor-wall { stroke: var(--hestia-text, #212121); stroke-width: 1.2; stroke-linecap: round; }
  .plan-editor-device { fill: var(--hestia-muted, #777); stroke: var(--hestia-border, #ddd); stroke-width: 0.5; cursor: pointer; }
  .plan-editor-device.selected { fill: var(--hestia-accent, #03a9f4); stroke: var(--hestia-accent, #03a9f4); }
  .plan-editor-door { fill: var(--hestia-accent, #03a9f4); opacity: 0.7; }
  .plan-editor-fixture { fill: var(--hestia-muted, #777); opacity: 0.6; }
  .plan-editor-status { margin: 0; min-height: 1.2em; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
  .plan-editor-hint { margin: 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); font-size: 0.85rem; }
`;

const round = (value) => Math.round(value * 100) / 100;
const clamp = (value) => Math.max(0, Math.min(100, round(value)));
const snap = (value) => Math.max(0, Math.min(100, Math.round(value / grid) * grid));

function clonePlan(plan) {
  const base = { rooms: [], walls: [], devices: [], doors: [], fixtures: [] };
  if (!plan) return base;
  return {
    rooms: (plan.rooms ?? []).map((room) => ({ room: room.room, points: room.points.map(([x, y]) => [x, y]) })),
    walls: (plan.walls ?? []).map((wall) => ({ points: wall.points.map(([x, y]) => [x, y]) })),
    devices: (plan.devices ?? []).map((device) => ({ ...device })),
    doors: (plan.doors ?? []).map((door) => ({ ...door })),
    fixtures: (plan.fixtures ?? []).map((fixture) => ({ ...fixture })),
  };
}

function hasArea(points) {
  let area = 0;
  for (let index = 0, previous = points.length - 1; index < points.length; previous = index, index += 1) {
    area += points[previous][0] * points[index][1] - points[index][0] * points[previous][1];
  }
  return Math.abs(area) > 0.01;
}

/**
 * Build the plan editor. `onSave(plan)` receives a validated plan; it may return
 * a promise resolving to `{ ok }` (the dashboard save) or nothing (the editor's
 * `config-changed`). `onClose` removes the editor.
 */
export function createPlanEditor({ hass, hestia, plan, onSave, onClose }) {
  const rooms = hestia?.rooms ?? [];
  let draft = clonePlan(plan);
  const undoStack = [];
  const markerNodes = new Map();
  let mode = 'room';
  let roomId = rooms.find((room) => !draft.rooms.some((entry) => entry.room === room.id))?.id
    ?? rooms[0]?.id ?? '';
  let points = [];
  let wallStart;
  let selectedDevice;
  let fixtureKind = localize(hass, 'planEditor.fixtureDefault');
  let deviceEntity = availableEntities()[0] ?? '';

  function availableEntities() {
    return rooms
      .flatMap((room) => room.entities ?? [])
      .filter((id) => !draft.devices.some((device) => device.entity === id));
  }

  function entityName(id) {
    return hass?.states?.[id]?.attributes?.friendly_name ?? id;
  }

  function snapshot() {
    undoStack.push(clonePlan(draft));
    if (undoStack.length > undoLimit) undoStack.shift();
  }

  function undo() {
    const previous = undoStack.pop();
    if (!previous) return;
    draft = previous;
    points = [];
    wallStart = undefined;
    selectedDevice = undefined;
    render();
  }

  const status = h('p', { class: 'plan-editor-status', role: 'status' });
  const roomLayer = h('g', {});
  const wallLayer = h('g', {});
  const decorLayer = h('g', {});
  const deviceLayer = h('g', {});
  const svg = h('svg', {
    class: 'plan-editor-canvas',
    viewBox: '0 0 100 100',
    tabindex: '0',
    role: 'application',
    'aria-label': localize(hass, 'planEditor.title'),
  }, roomLayer, wallLayer, decorLayer, deviceLayer);

  function pointFrom(event) {
    const rect = svg.getBoundingClientRect();
    const width = rect.width || 100;
    const height = rect.height || 100;
    return [
      snap(((event.clientX - rect.left) / width) * 100),
      snap(((event.clientY - rect.top) / height) * 100),
    ];
  }

  function snapWall([x, y]) {
    let best = [x, y];
    let distance = wallSnap;
    for (const wall of draft.walls) {
      for (const [wx, wy] of wall.points) {
        const next = Math.hypot(wx - x, wy - y);
        if (next < distance) {
          distance = next;
          best = [wx, wy];
        }
      }
    }
    return best;
  }

  function finishRoom() {
    if (points.length < 3) {
      status.textContent = localize(hass, 'planEditor.needThreePoints');
      return;
    }
    if (!hasArea(points)) {
      status.textContent = localize(hass, 'planEditor.degenerate');
      return;
    }
    snapshot();
    draft.rooms = draft.rooms.filter((entry) => entry.room !== roomId);
    draft.rooms.push({ room: roomId, points: points.map(([x, y]) => [x, y]) });
    points = [];
    roomId = rooms.find((room) => !draft.rooms.some((entry) => entry.room === room.id))?.id
      ?? roomId;
    status.textContent = '';
    render();
  }

  function removeDevice() {
    if (selectedDevice === undefined) return;
    snapshot();
    draft.devices.splice(selectedDevice, 1);
    selectedDevice = undefined;
    deviceEntity = availableEntities()[0] ?? '';
    status.textContent = '';
    render();
  }

  function handleCanvasClick(event) {
    const point = pointFrom(event);
    if (mode === 'room') {
      points.push(point);
      render();
      return;
    }
    if (mode === 'wall') {
      const snapped = snapWall(point);
      if (!wallStart) {
        wallStart = snapped;
        render();
        return;
      }
      if (wallStart[0] !== snapped[0] || wallStart[1] !== snapped[1]) {
        snapshot();
        draft.walls.push({ points: [wallStart, snapped] });
      }
      wallStart = undefined;
      render();
      return;
    }
    if (mode === 'device') {
      if (selectedDevice !== undefined) {
        const device = draft.devices[selectedDevice];
        if (!device) return;
        snapshot();
        device.x = point[0];
        device.y = point[1];
        updateMarker(device);
        return;
      }
      if (!deviceEntity) return;
      snapshot();
      draft.devices.push({ entity: deviceEntity, x: point[0], y: point[1] });
      deviceEntity = availableEntities()[0] ?? '';
      render();
      return;
    }
    if (mode === 'door') {
      snapshot();
      draft.doors.push({ x: point[0], y: point[1] });
      render();
      return;
    }
    const kind = fixtureKind.trim();
    if (!kind) {
      status.textContent = localize(hass, 'planEditor.fixtureKind');
      return;
    }
    snapshot();
    draft.fixtures.push({ kind, x: point[0], y: point[1] });
    render();
  }

  svg.addEventListener('click', handleCanvasClick);
  svg.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      event.preventDefault();
      undo();
      return;
    }
    if (selectedDevice === undefined) return;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      removeDevice();
      return;
    }
    const step = event.shiftKey ? 5 : 1;
    const moves = {
      ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const device = draft.devices[selectedDevice];
    if (!device) return;
    snapshot();
    device.x = clamp(device.x + move[0]);
    device.y = clamp(device.y + move[1]);
    updateMarker(device);
  });

  function updateMarker(device) {
    const node = markerNodes.get(device.entity);
    if (!node) return;
    node.setAttribute('cx', device.x);
    node.setAttribute('cy', device.y);
    node.setAttribute('aria-label', localize(hass, 'planEditor.deviceLabelValue', {
      name: entityName(device.entity),
      x: device.x,
      y: device.y,
    }));
  }

  function renderDevices() {
    for (const device of draft.devices) {
      let node = markerNodes.get(device.entity);
      if (!node) {
        node = h('circle', {
          class: 'plan-editor-device',
          r: '2.4',
          tabindex: '0',
          role: 'button',
          onclick: (event) => {
            event.stopPropagation();
            selectedDevice = draft.devices.findIndex((entry) => entry.entity === device.entity);
            render();
          },
          onkeydown: (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            selectedDevice = draft.devices.findIndex((entry) => entry.entity === device.entity);
            render();
          },
        });
        node.dataset.entity = device.entity;
        markerNodes.set(device.entity, node);
        deviceLayer.append(node);
      }
      node.setAttribute('cx', device.x);
      node.setAttribute('cy', device.y);
      node.setAttribute('aria-label', localize(hass, 'planEditor.deviceLabelValue', {
        name: entityName(device.entity),
        x: device.x,
        y: device.y,
      }));
      node.classList.toggle('selected', selectedDevice !== undefined
        && draft.devices[selectedDevice]?.entity === device.entity);
    }
    for (const [entity, node] of markerNodes) {
      if (!draft.devices.some((device) => device.entity === entity)) {
        node.remove();
        markerNodes.delete(entity);
      }
    }
  }

  function renderLayers() {
    roomLayer.replaceChildren();
    for (const entry of draft.rooms) {
      const pointsAttribute = entry.points.map(([x, y]) => `${x},${y}`).join(' ');
      roomLayer.append(h('polygon', { class: 'plan-editor-room', points: pointsAttribute }));
    }
    if (points.length) {
      if (points.length > 1) {
        roomLayer.append(h('polyline', {
          class: 'plan-editor-draft',
          points: points.map(([x, y]) => `${x},${y}`).join(' '),
        }));
      }
      for (const [x, y] of points) {
        roomLayer.append(h('circle', { class: 'plan-editor-point', cx: x, cy: y, r: '1.2' }));
      }
    }

    wallLayer.replaceChildren();
    for (const wall of draft.walls) {
      const [[x1, y1], [x2, y2]] = wall.points;
      wallLayer.append(h('line', { class: 'plan-editor-wall', x1, y1, x2, y2 }));
    }
    if (wallStart) {
      wallLayer.append(h('circle', {
        class: 'plan-editor-point', cx: wallStart[0], cy: wallStart[1], r: '1.2',
      }));
    }

    decorLayer.replaceChildren();
    for (const door of draft.doors) {
      decorLayer.append(h('rect', {
        class: 'plan-editor-door', x: door.x - 2, y: door.y - 2, width: 4, height: 4, rx: 1,
      }));
    }
    for (const fixture of draft.fixtures) {
      const node = h('circle', {
        class: 'plan-editor-fixture', cx: fixture.x, cy: fixture.y, r: 1.6,
      });
      node.append(h('svg:title', {}, fixture.kind));
      decorLayer.append(node);
    }
  }

  const modeButtons = ['room', 'wall', 'device', 'door', 'fixture'].map((id) => h('button', {
    type: 'button',
    'aria-pressed': 'false',
    onclick: () => {
      mode = id;
      points = [];
      wallStart = undefined;
      selectedDevice = undefined;
      render();
    },
  }, localize(hass, `planEditor.${id}`)));

  const roomSelect = h('select', {
    'aria-label': localize(hass, 'planEditor.roomLabel'),
    onchange: (event) => {
      roomId = event.target.value;
      points = [];
      render();
    },
  });
  for (const room of rooms) {
    roomSelect.append(h('option', { value: room.id }, room.label));
  }
  roomSelect.value = roomId;

  const deviceSelect = h('select', {
    'aria-label': localize(hass, 'planEditor.deviceLabel'),
    onchange: (event) => {
      deviceEntity = event.target.value;
      selectedDevice = undefined;
      render();
    },
  });
  for (const id of availableEntities()) {
    deviceSelect.append(h('option', { value: id }, entityName(id)));
  }
  deviceSelect.value = deviceEntity;

  const fixtureInput = h('input', {
    type: 'text',
    value: fixtureKind,
    'aria-label': localize(hass, 'planEditor.fixtureKind'),
    oninput: (event) => { fixtureKind = event.target.value; },
  });

  const finishButton = h('button', {
    type: 'button',
    onclick: finishRoom,
  }, localize(hass, 'planEditor.finishRoom'));
  const removeButton = h('button', {
    type: 'button',
    onclick: removeDevice,
  }, localize(hass, 'planEditor.removeDevice'));
  const undoButton = h('button', { type: 'button', onclick: undo }, localize(hass, 'planEditor.undo'));
  const saveButton = h('button', {
    type: 'button',
    class: 'primary',
    onclick: () => { save(); },
  }, localize(hass, 'planEditor.save'));
  const closeButton = h('button', {
    type: 'button',
    onclick: () => onClose?.(),
  }, localize(hass, 'planEditor.close'));

  async function save() {
    if (draft.rooms.some((entry) => !hasArea(entry.points))) {
      status.textContent = localize(hass, 'planEditor.degenerate');
      return;
    }
    let validated;
    try {
      validated = validateConfig({ ...hestia, plan: clonePlan(draft) });
    } catch (error) {
      status.textContent = error.message;
      return;
    }
    let result;
    try {
      result = await onSave?.(validated.plan);
    } catch {
      result = { ok: false };
    }
    if (result && result.ok === false) {
      status.textContent = localize(hass, 'planEditor.saveFailed');
      return;
    }
    status.textContent = result
      ? localize(hass, 'planEditor.saved')
      : localize(hass, 'planEditor.applied');
  }

  const toolbar = h('div', { class: 'plan-editor-toolbar' },
    ...modeButtons,
    roomSelect,
    deviceSelect,
    fixtureInput,
    finishButton,
    removeButton,
    undoButton,
    saveButton,
    closeButton);

  const root = h('section', { class: 'plan-editor' },
    h('style', {}, styles),
    h('h3', {}, localize(hass, 'planEditor.title')),
    h('p', { class: 'plan-editor-hint' }, localize(hass, 'planEditor.instructions')),
    toolbar,
    svg,
    status);

  function render() {
    modeButtons.forEach((buttonNode, index) => {
      buttonNode.setAttribute('aria-pressed', String(['room', 'wall', 'device', 'door', 'fixture'][index] === mode));
    });
    roomSelect.value = roomId;
    deviceSelect.replaceChildren();
    for (const id of availableEntities()) {
      deviceSelect.append(h('option', { value: id }, entityName(id)));
    }
    if (selectedDevice === undefined && availableEntities().includes(deviceEntity)) {
      deviceSelect.value = deviceEntity;
    } else {
      deviceSelect.value = '';
    }
    deviceSelect.hidden = mode !== 'device';
    roomSelect.hidden = mode !== 'room';
    fixtureInput.hidden = mode !== 'fixture';
    finishButton.hidden = mode !== 'room';
    removeButton.hidden = selectedDevice === undefined;
    renderLayers();
    renderDevices();
  }

  render();
  return {
    root,
    save,
    undo,
    getPlan: () => draft,
    getUndoDepth: () => undoStack.length,
  };
}
