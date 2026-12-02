export const cardType = 'custom:hestia-community';

const versions = new Set([1, 2]);
const iconPattern = /^mdi:[a-z0-9-]+$/;

function exactFields(value, fields) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length && fields.every((key) => Object.hasOwn(value, key));
}

function roomFields(value) {
  return exactFields(value, ['id', 'label', 'entities'])
    || exactFields(value, ['id', 'label', 'entities', 'icon']);
}

export function validateConfig(value) {
  if (!exactFields(value, ['version', 'rooms']) || !versions.has(value.version) || !Array.isArray(value.rooms)) {
    throw new Error('Expected a Hestia configuration with version 1 or 2 and a rooms list.');
  }

  const roomIds = new Set();
  const entityIds = new Set();
  for (const room of value.rooms) {
    if (!roomFields(room)
      || typeof room.id !== 'string' || !/^[a-z][a-z0-9_-]{0,99}$/.test(room.id)
      || typeof room.label !== 'string' || !room.label.trim() || room.label.length > 100
      || !Array.isArray(room.entities) || roomIds.has(room.id)) {
      throw new Error('Each room needs a unique ID, a label and an entity list.');
    }
    if (Object.hasOwn(room, 'icon') && (typeof room.icon !== 'string' || !iconPattern.test(room.icon))) {
      throw new Error('A room icon must look like mdi:home.');
    }
    roomIds.add(room.id);
    for (const entity of room.entities) {
      if (typeof entity !== 'string' || !/^[a-z][a-z0-9_]*\.[a-z0-9_]+$/.test(entity) || entityIds.has(entity)) {
        throw new Error('Each entity must have a valid Home Assistant ID and belong to one room.');
      }
      entityIds.add(entity);
    }
  }

  // Version 1 configurations are migrated to version 2, which adds room icons.
  const migrated = structuredClone(value);
  migrated.version = 2;
  return migrated;
}

const percent = (number) => typeof number === 'number' && Number.isFinite(number)
  && number >= 0 && number <= 100;

// Floor plan areas are card-level display options, not part of the stored rooms.
// Positions and sizes are percentages of the plan, so they work at every width.
export function validateFloorplan(value, rooms) {
  if (value === undefined) return undefined;
  const withImage = exactFields(value, ['image', 'rooms']);
  if (!withImage && !exactFields(value, ['rooms'])) {
    throw new Error('Expected a floor plan with a room layout and an optional image path.');
  }
  if (withImage
    && (typeof value.image !== 'string' || !value.image.startsWith('/local/')
      || value.image.includes('..') || /\s/.test(value.image))) {
    throw new Error('A floor plan image must be a path inside /local/.');
  }
  if (value.rooms === null || typeof value.rooms !== 'object' || Array.isArray(value.rooms)) {
    throw new Error('A floor plan needs a room layout keyed by room ID.');
  }

  const known = new Set(rooms.map((room) => room.id));
  const layout = {};
  for (const [id, area] of Object.entries(value.rooms)) {
    if (!known.has(id)) {
      throw new Error('A floor plan room must match a configured room.');
    }
    if (!exactFields(area, ['x', 'y', 'width', 'height'])
      || !percent(area.x) || !percent(area.y) || !percent(area.width) || !percent(area.height)
      || area.width === 0 || area.height === 0
      || area.x + area.width > 100 || area.y + area.height > 100) {
      throw new Error('A floor plan room needs x, y, width and height percentages that fit inside the plan.');
    }
    layout[id] = { x: area.x, y: area.y, width: area.width, height: area.height };
  }
  return { ...(withImage ? { image: value.image } : {}), rooms: layout };
}
