// A deterministic default House plan for a home that has not drawn one. Rooms
// are laid out in a plain grid sized by their count, and each configured light
// gets a spread-out position inside its room's polygon. Nothing here is random
// or shaped after any particular home.
const viewBox = 100;
const padding = 4;
const gap = 4;
const round = (value) => Math.round(value * 100) / 100;

/** Column count for a home: never three columns for three rooms. */
export function gridColumns(count) {
  if (count <= 1) return 1;
  if (count <= 4) return 2;
  return 3;
}

function spreadPositions(count, x, y, width, height) {
  if (count === 0) return [];
  const columns = Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / columns);
  const marginX = Math.min(width * 0.18, width / 4);
  const marginY = Math.min(height * 0.18, height / 4);
  const innerWidth = width - marginX * 2;
  const innerHeight = height - marginY * 2;
  const stepX = innerWidth / columns;
  const stepY = innerHeight / rows;
  return Array.from({ length: count }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    return [
      round(x + marginX + stepX * (column + 0.5)),
      round(y + marginY + stepY * (row + 0.5)),
    ];
  });
}

function roomPolygon(x, y, width, height) {
  return [
    [round(x), round(y)],
    [round(x + width), round(y)],
    [round(x + width), round(y + height)],
    [round(x), round(y + height)],
  ];
}

/**
 * Build a plan from the configured rooms. The same room list always produces
 * the same plan. An empty room list produces an empty plan rather than a broken
 * one; the card shows its empty state before the plan could be mounted.
 */
export function generateDefaultPlan(rooms = []) {
  const entries = (rooms ?? []).filter((room) => room && room.id);
  const plan = { rooms: [], walls: [], devices: [], doors: [], fixtures: [] };
  if (!entries.length) return plan;

  const columns = gridColumns(entries.length);
  const rows = Math.ceil(entries.length / columns);
  const cellWidth = (viewBox - padding * 2 - gap * (columns - 1)) / columns;
  const cellHeight = (viewBox - padding * 2 - gap * (rows - 1)) / rows;

  entries.forEach((room, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = padding + column * (cellWidth + gap);
    const y = padding + row * (cellHeight + gap);
    plan.rooms.push({ room: room.id, points: roomPolygon(x, y, cellWidth, cellHeight) });

    const lights = (room.entities ?? []).filter((id) => id.startsWith('light.'));
    const positions = spreadPositions(lights.length, x, y, cellWidth, cellHeight);
    lights.forEach((entity, lightIndex) => {
      plan.devices.push({ entity, x: positions[lightIndex][0], y: positions[lightIndex][1] });
    });
  });

  return plan;
}

/** True when the configuration has not drawn any part of a plan. */
export function isPlanEmpty(plan) {
  if (!plan || typeof plan !== 'object') return true;
  return !['rooms', 'walls', 'devices', 'doors', 'fixtures']
    .some((key) => Array.isArray(plan[key]) && plan[key].length > 0);
}
