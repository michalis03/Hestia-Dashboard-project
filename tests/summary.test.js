import assert from 'node:assert/strict';
import { test } from 'node:test';
import { summarizeRoom } from '../src/summary.js';

function hass(states) {
  return { states };
}

test('counts the lights that are on', () => {
  const states = {
    'light.example_lamp': { state: 'on', attributes: {} },
    'light.example_ceiling': { state: 'off', attributes: {} },
    'light.example_strip': { state: 'on', attributes: {} },
    'light.example_unavailable': { state: 'unavailable', attributes: {} },
  };
  const summary = summarizeRoom(hass(states), Object.keys(states));
  assert.equal(summary.hasLights, true);
  assert.equal(summary.lightsOn, 2);
});

test('reports rooms without lights and missing states safely', () => {
  assert.deepEqual(summarizeRoom(hass({}), ['light.example_missing']), {
    hasLights: false,
    lightsOn: 0,
    openDoorsOrWindows: 0,
    temperatureId: undefined,
    humidityId: undefined,
  });
  assert.deepEqual(summarizeRoom(undefined, ['light.example_lamp']), {
    hasLights: false,
    lightsOn: 0,
    openDoorsOrWindows: 0,
    temperatureId: undefined,
    humidityId: undefined,
  });
});

test('counts open doors, windows and generic openings', () => {
  const states = {
    'binary_sensor.example_door': { state: 'on', attributes: { device_class: 'door' } },
    'binary_sensor.example_window': { state: 'on', attributes: { device_class: 'window' } },
    'binary_sensor.example_garage': { state: 'off', attributes: { device_class: 'garage_door' } },
    'binary_sensor.example_opening': { state: 'on', attributes: { device_class: 'opening' } },
    'binary_sensor.example_motion': { state: 'on', attributes: { device_class: 'motion' } },
    'binary_sensor.example_unknown': { state: 'on', attributes: {} },
  };
  const summary = summarizeRoom(hass(states), Object.keys(states));
  assert.equal(summary.openDoorsOrWindows, 3);
});

test('uses the first temperature and humidity sensor in room order', () => {
  const states = {
    'sensor.example_temperature': { state: '21.5', attributes: { device_class: 'temperature' } },
    'sensor.example_temperature_two': { state: '19', attributes: { device_class: 'temperature' } },
    'sensor.example_humidity': { state: '40', attributes: { device_class: 'humidity' } },
    'sensor.example_humidity_two': { state: '45', attributes: { device_class: 'humidity' } },
    'sensor.example_power': { state: '3', attributes: { device_class: 'power' } },
  };
  const summary = summarizeRoom(hass(states), Object.keys(states));
  assert.equal(summary.temperatureId, 'sensor.example_temperature');
  assert.equal(summary.humidityId, 'sensor.example_humidity');
});
