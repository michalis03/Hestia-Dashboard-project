const openingClasses = new Set(['door', 'garage_door', 'opening', 'window']);

export function summarizeRoom(hass, entityIds) {
  let hasLights = false;
  let lightsOn = 0;
  let openDoorsOrWindows = 0;
  let temperatureId;
  let humidityId;

  for (const id of entityIds) {
    const entity = hass?.states?.[id];
    if (!entity) continue;
    const domain = id.split('.')[0];
    if (domain === 'light') {
      hasLights = true;
      if (entity.state === 'on') lightsOn += 1;
    } else if (domain === 'binary_sensor') {
      if (openingClasses.has(entity.attributes?.device_class) && entity.state === 'on') {
        openDoorsOrWindows += 1;
      }
    } else if (domain === 'sensor' && !temperatureId && entity.attributes?.device_class === 'temperature') {
      temperatureId = id;
    } else if (domain === 'sensor' && !humidityId && entity.attributes?.device_class === 'humidity') {
      humidityId = id;
    }
  }

  return { hasLights, lightsOn, openDoorsOrWindows, temperatureId, humidityId };
}
