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
