import { localize } from './localize.js';

const domains = new Set([
  'binary_sensor', 'camera', 'climate', 'cover', 'fan', 'light', 'media_player', 'sensor', 'switch', 'weather',
]);

// Diagnostic and config entities belong to the device's own settings, not to a
// room. They are only filtered here: an entity a user configured by hand must
// still render in the card.
const isInternal = (entry) => entry?.entity_category === 'diagnostic' || entry?.entity_category === 'config';

export function discoverRooms(hass) {
  const rooms = new Map(Object.values(hass.areas ?? {}).map(({ area_id, name }) => [
    area_id, { id: `area-${area_id}`, label: name, entities: [] },
  ]));
  const unassigned = { id: 'unassigned', label: localize(hass, 'editor.unassigned'), entities: [] };
  for (const [id, state] of Object.entries(hass.states ?? {}).sort(([left], [right]) => left.localeCompare(right))) {
    const entry = hass.entities?.[id];
    if (!domains.has(id.split('.')[0])
      || entry?.hidden || entry?.hidden_by || entry?.disabled_by || isInternal(entry)) continue;
    const area = entry?.area_id ?? hass.devices?.[entry?.device_id]?.area_id;
    const room = rooms.get(area) ?? unassigned;
    room.entities.push({ id, label: state.attributes?.friendly_name ?? id });
  }
  return [...rooms.values(), ...(unassigned.entities.length ? [unassigned] : [])];
}
