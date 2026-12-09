export const cardType = 'custom:hestia-community';

const versions = new Set([1, 2, 3]);
const iconPattern = /^mdi:[a-z0-9-]+$/;
const entityPattern = /^[a-z][a-z0-9_]*\.[a-z0-9_]+$/;
const servicePattern = /^[a-z_]+\.[a-z_0-9]+$/;
const scriptPattern = /^script\.[a-z0-9_]+$/;
const personPattern = /^person\.[a-z0-9_]+$/;
const colourPattern = /^#[0-9a-f]{6}$/i;

// The eight themes from the roadmap. The ids are what the configuration stores;
// the display names live in the README and the app itself.
const themes = new Set([
  'sky',
  'device',
  'daylight',
  'dusk',
  'midnight',
  'aegean',
  'olive',
  'graphite',
]);

// Every app field is optional in version 3, so a fresh or migrated room list is
// valid without any of them.
const appFields = [
  'theme',
  'webFonts',
  'weather',
  'shoppingList',
  'mediaPlayer',
  'announcements',
  'moods',
  'watchList',
  'houseEmpty',
  'presence',
  'plan',
  'ambient',
];
const versionThreeFields = ['version', 'rooms', ...appFields];
const versionMessage = 'Expected a Hestia configuration with version 1, 2 or 3 and a rooms list.';

function exactFields(value, fields) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length && fields.every((key) => Object.hasOwn(value, key));
}

function onlyKnownFields(value, fields) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every((key) => fields.includes(key));
}

function roomFields(value) {
  return exactFields(value, ['id', 'label', 'entities'])
    || exactFields(value, ['id', 'label', 'entities', 'icon']);
}

function isLabel(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 100;
}

function isEntityId(value) {
  return typeof value === 'string' && entityPattern.test(value);
}

const percent = (number) => typeof number === 'number' && Number.isFinite(number)
  && number >= 0 && number <= 100;

function isPoint(value) {
  return Array.isArray(value) && value.length === 2 && percent(value[0]) && percent(value[1]);
}

export function validateConfig(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value) || !versions.has(value.version)) {
    throw new Error(versionMessage);
  }
  const shapeOk = value.version === 3
    ? onlyKnownFields(value, versionThreeFields) && Object.hasOwn(value, 'rooms')
    : exactFields(value, ['version', 'rooms']);
  if (!shapeOk || !Array.isArray(value.rooms)) {
    throw new Error(versionMessage);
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
      if (!isEntityId(entity) || entityIds.has(entity)) {
        throw new Error('Each entity must have a valid Home Assistant ID and belong to one room.');
      }
      entityIds.add(entity);
    }
  }

  // Version 1 and 2 configurations carry only rooms; both migrate to version 3
  // in memory. Version 3 keeps the app fields, after checking them.
  const migrated = structuredClone(value);
  migrated.version = 3;
  if (value.version === 3) validateAppFields(migrated, roomIds);
  return migrated;
}

function validateTheme(value) {
  if (typeof value !== 'string' || !themes.has(value)) {
    throw new Error('A theme must be one of the eight Hestia themes.');
  }
}

function validateEntityField(name, value) {
  if (!isEntityId(value)) {
    throw new Error(`\`${name}\` must be a Home Assistant entity ID.`);
  }
}

function validateAnnouncements(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)
    || !Object.hasOwn(value, 'target')
    || !Object.keys(value).every((key) => key === 'target' || key === 'phrases')) {
    throw new Error('An announcements object needs a target and optional phrases.');
  }
  if (!isLabel(value.target)) {
    throw new Error('An announcement target must be a service or target name.');
  }
  if (Object.hasOwn(value, 'phrases')
    && (!Array.isArray(value.phrases)
      || value.phrases.length > 20
      || !value.phrases.every((phrase) => isLabel(phrase) && phrase.length <= 200))) {
    throw new Error('Announcement phrases must be a list of short strings.');
  }
}

function validateMoods(value) {
  if (!Array.isArray(value)) {
    throw new Error('`moods` must be a list.');
  }
  const moodFields = ['name', 'icon', 'colour', 'service', 'script', 'confirm'];
  for (const mood of value) {
    if (mood === null || typeof mood !== 'object' || Array.isArray(mood)
      || !Object.keys(mood).every((key) => moodFields.includes(key))
      || !isLabel(mood.name)
      || typeof mood.icon !== 'string' || !iconPattern.test(mood.icon)
      || typeof mood.colour !== 'string' || !colourPattern.test(mood.colour)) {
      throw new Error('A mood needs a name, an mdi: icon and a colour like #a33d12.');
    }
    const hasService = Object.hasOwn(mood, 'service');
    const hasScript = Object.hasOwn(mood, 'script');
    if (hasService === hasScript) {
      throw new Error('A mood needs either a service or a script, not both.');
    }
    if (hasService && (typeof mood.service !== 'string' || !servicePattern.test(mood.service))) {
      throw new Error('A mood service must look like light.turn_on.');
    }
    if (hasScript && (typeof mood.script !== 'string' || !scriptPattern.test(mood.script))) {
      throw new Error('A mood script must be a script entity.');
    }
    if (Object.hasOwn(mood, 'confirm') && typeof mood.confirm !== 'boolean') {
      throw new Error('A mood confirmation must be true or false.');
    }
  }
}

function validateWatchList(value) {
  if (!Array.isArray(value)
    || !value.every(isEntityId)
    || new Set(value).size !== value.length) {
    throw new Error('`watchList` must be a list of unique Home Assistant entity IDs.');
  }
}

function validateAmbient(value) {
  const ambientFields = ['mode', 'idleSeconds'];
  if (value === null || typeof value !== 'object' || Array.isArray(value)
    || !Object.keys(value).every((key) => ambientFields.includes(key))) {
    throw new Error('`ambient` may only contain `mode` and `idleSeconds`.');
  }
  if (Object.hasOwn(value, 'mode') && !['auto', 'on', 'off'].includes(value.mode)) {
    throw new Error('An ambient mode must be `auto`, `on` or `off`.');
  }
  if (Object.hasOwn(value, 'idleSeconds')
    && (!Number.isInteger(value.idleSeconds) || value.idleSeconds < 5 || value.idleSeconds > 3600)) {
    throw new Error('`ambient.idleSeconds` must be a whole number from 5 to 3600.');
  }
}

function validatePresence(value) {
  if (!exactFields(value, ['person', 'user'])) {
    throw new Error('`presence` needs a person entity and a user.');
  }
  if (typeof value.person !== 'string' || !personPattern.test(value.person)) {
    throw new Error('A presence mapping needs a `person.` entity.');
  }
  if (!isLabel(value.user)) {
    throw new Error('A presence mapping needs a user name.');
  }
}

function validatePlan(value, roomIds) {
  const planFields = ['rooms', 'walls', 'devices', 'doors', 'fixtures'];
  if (value === null || typeof value !== 'object' || Array.isArray(value)
    || !Object.keys(value).every((key) => planFields.includes(key))) {
    throw new Error('A plan may only contain rooms, walls, devices, doors and fixtures.');
  }
  for (const [key, entries] of Object.entries(value)) {
    if (!Array.isArray(entries)) {
      throw new Error(`\`plan.${key}\` must be a list.`);
    }
  }

  const planRoomIds = new Set();
  for (const room of value.rooms ?? []) {
    if (!exactFields(room, ['room', 'points'])
      || typeof room.room !== 'string' || !roomIds.has(room.room)
      || planRoomIds.has(room.room)
      || !Array.isArray(room.points) || room.points.length < 3
      || !room.points.every(isPoint)) {
      throw new Error('A plan room needs a configured room ID and a polygon of points.');
    }
    planRoomIds.add(room.room);
  }
  for (const wall of value.walls ?? []) {
    if (!exactFields(wall, ['points'])
      || !Array.isArray(wall.points) || wall.points.length !== 2
      || !wall.points.every(isPoint)) {
      throw new Error('A plan wall needs two points.');
    }
  }
  for (const device of value.devices ?? []) {
    if (!exactFields(device, ['entity', 'x', 'y'])
      || !isEntityId(device.entity) || !percent(device.x) || !percent(device.y)) {
      throw new Error('A plan device needs an entity ID and x and y percentages.');
    }
  }
  for (const door of value.doors ?? []) {
    if (!exactFields(door, ['x', 'y']) || !percent(door.x) || !percent(door.y)) {
      throw new Error('A plan door needs x and y percentages.');
    }
  }
  for (const fixture of value.fixtures ?? []) {
    if (!exactFields(fixture, ['kind', 'x', 'y'])
      || !isLabel(fixture.kind) || !percent(fixture.x) || !percent(fixture.y)) {
      throw new Error('A plan fixture needs a kind plus x and y percentages.');
    }
  }
}

function validateAppFields(value, roomIds) {
  if (Object.hasOwn(value, 'theme')) validateTheme(value.theme);
  if (Object.hasOwn(value, 'webFonts') && typeof value.webFonts !== 'boolean') {
    throw new Error('`webFonts` must be true or false.');
  }
  for (const name of ['weather', 'shoppingList', 'mediaPlayer', 'houseEmpty']) {
    if (Object.hasOwn(value, name)) validateEntityField(name, value[name]);
  }
  if (Object.hasOwn(value, 'announcements')) validateAnnouncements(value.announcements);
  if (Object.hasOwn(value, 'moods')) validateMoods(value.moods);
  if (Object.hasOwn(value, 'watchList')) validateWatchList(value.watchList);
  if (Object.hasOwn(value, 'presence')) validatePresence(value.presence);
  if (Object.hasOwn(value, 'plan')) validatePlan(value.plan, roomIds);
  if (Object.hasOwn(value, 'ambient')) validateAmbient(value.ambient);
}

// Browsers and Home Assistant resolve /local/ URLs after percent-decoding, so a
// raw check can be bypassed with an encoded traversal such as %2e%2e. Decode once
// and validate the decoded path. Percent-encoding is deliberately not supported in
// image paths, so anything still containing '%' after one decode is rejected too.
function hasControlOrSpace(value) {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    // ASCII controls and space, DEL, and any Unicode whitespace.
    if (code <= 32 || code === 127 || /\s/.test(value[i])) return true;
  }
  return false;
}

function normalizeImagePath(value) {
  if (typeof value !== 'string') {
    throw new Error('A floor plan image must be a path inside /local/.');
  }
  let decoded;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    // A malformed escape sequence (URIError) is never a valid path.
    throw new Error('A floor plan image must be a path inside /local/.');
  }
  if (decoded.includes('%')
    || !decoded.startsWith('/local/')
    || decoded.includes('..')
    || hasControlOrSpace(decoded)) {
    throw new Error('A floor plan image must be a path inside /local/.');
  }
  return decoded;
}

// Floor plan areas are card-level display options, not part of the stored rooms.
// Positions and sizes are percentages of the plan, so they work at every width.
export function validateFloorplan(value, rooms) {
  if (value === undefined) return undefined;
  const withImage = exactFields(value, ['image', 'rooms']);
  if (!withImage && !exactFields(value, ['rooms'])) {
    throw new Error('Expected a floor plan with a room layout and an optional image path.');
  }
  // The saved configuration keeps the decoded path, never the raw encoding.
  const image = withImage ? normalizeImagePath(value.image) : undefined;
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
  return { ...(withImage ? { image } : {}), rooms: layout };
}
