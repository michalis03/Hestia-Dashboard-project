import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Window } from 'happy-dom';

const window = new Window();
globalThis.window = window;
globalThis.document = window.document;
globalThis.HTMLElement = window.HTMLElement;
globalThis.customElements = window.customElements;
globalThis.CustomEvent = window.CustomEvent;
globalThis.Event = window.Event;

const originalInfo = console.info;
console.info = () => {};
await import('../src/card.js?onboarding-behaviour');
console.info = originalInfo;

function adminHass(overrides = {}) {
  return {
    user: { is_admin: true },
    areas: {
      living: { area_id: 'living', name: 'Sample room' },
      second: { area_id: 'second', name: 'Second room' },
    },
    devices: {},
    entities: {
      'light.example_lamp': { area_id: 'living' },
      'sensor.example_temperature': { area_id: 'living' },
      'switch.example_switch': { area_id: 'second' },
      'light.example_hall': {},
    },
    states: {
      'light.example_lamp': {
        entity_id: 'light.example_lamp',
        state: 'on',
        attributes: { friendly_name: 'Example lamp' },
      },
      'sensor.example_temperature': {
        entity_id: 'sensor.example_temperature',
        state: '21.5',
        attributes: { friendly_name: 'Example temperature' },
      },
      'switch.example_switch': {
        entity_id: 'switch.example_switch',
        state: 'off',
        attributes: { friendly_name: 'Example switch' },
      },
      'light.example_hall': {
        entity_id: 'light.example_hall',
        state: 'off',
        attributes: { friendly_name: 'Example hall light' },
      },
    },
    ...overrides,
  };
}

function makeCard(config, hass) {
  const card = document.createElement('hestia-community');
  card.setConfig(config);
  if (hass) card.hass = hass;
  document.body.append(card);
  return card;
}

function wizard(card) {
  return card.shadowRoot.querySelector('hestia-community-onboarding');
}

function boxes(root) {
  return [...root.querySelectorAll('input[type="checkbox"]')];
}

function press(root, label) {
  const control = [...root.querySelectorAll('button')]
    .find((node) => node.textContent === label || node.getAttribute('aria-label') === label);
  assert.ok(control, `button ${label} exists`);
  control.click();
}

function check(box) {
  box.checked = true;
  box.dispatchEvent(new window.Event('change'));
}

// Resolves after the wizard's async save has finished.
async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function sampleHestia() {
  return {
    version: 3,
    rooms: [{
      id: 'area-living',
      label: 'Sample room',
      entities: ['light.example_lamp', 'sensor.example_temperature'],
    }],
  };
}

function dashboardHass({ config, isAdmin = true, yaml = false, failSave = false, afterRead }) {
  const calls = [];
  let stored = structuredClone(config);
  const hass = {
    ...adminHass(),
    user: { is_admin: isAdmin },
    config: yaml ? { lovelace: { mode: 'yaml' } } : {},
    callWS: async (message) => {
      calls.push(structuredClone(message));
      if (message.type === 'lovelace/config') {
        const reply = structuredClone(stored);
        return afterRead ? afterRead(reply, calls) : reply;
      }
      if (message.type === 'lovelace/config/save') {
        if (failSave) throw new Error('save rejected');
        stored = structuredClone(message.config);
        return null;
      }
      throw new Error(`unexpected websocket call ${message.type}`);
    },
  };
  return { hass, calls };
}

function saveCall(calls) {
  return calls.find((call) => call.type === 'lovelace/config/save');
}

// Runs the four steps with the first discovered room selected.
function completeWizard(card) {
  const element = wizard(card);
  check(boxes(element)[0]);
  press(element, 'Next');
  press(element, 'Next');
  press(element, 'Next');
  press(element, 'Apply to this card');
  return element;
}

function masonryDashboard() {
  return {
    title: 'Sample dashboard',
    views: [{
      title: 'Home',
      cards: [
        { type: 'markdown', content: 'Sample text' },
        { type: 'custom:hestia-community' },
      ],
    }],
  };
}

function savedMasonry() {
  const config = masonryDashboard();
  config.views[0].cards[1] = { type: 'custom:hestia-community', hestia: sampleHestia() };
  return config;
}

test('shows the four-step wizard to an administrator when the card has no configuration', () => {
  const card = makeCard({ type: 'custom:hestia-community' }, adminHass());
  const element = wizard(card);
  assert.ok(element, 'wizard is rendered');
  assert.equal(element.querySelector('.step').textContent, 'Step 1 of 4');
  assert.equal(element.querySelector('h2').textContent, 'Choose rooms');
  const list = boxes(element);
  assert.equal(list.length, 2);
  assert.equal(list[0].closest('label').textContent, 'Sample room');
  assert.equal(list[1].closest('label').textContent, 'Second room');
  assert.equal(element.querySelector('.actions button').disabled, true);
});

test('asks an administrator to set the card up for other users', () => {
  const card = makeCard({ type: 'custom:hestia-community' }, adminHass({ user: { is_admin: false } }));
  const element = wizard(card);
  assert.ok(element);
  assert.equal(boxes(element).length, 0);
  assert.match(element.textContent, /Only a Home Assistant administrator/);
});

test('saves the selected rooms, devices, names and order straight to the dashboard', async () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const config = {
    title: 'Sample dashboard',
    views: [{
      title: 'Home',
      cards: [{ type: 'custom:hestia-community', view_layout: { position: 'main' } }],
    }],
  };
  const { hass, calls } = dashboardHass({ config });
  const card = makeCard(
    { type: 'custom:hestia-community', view_layout: { position: 'main' } },
    hass,
  );
  const element = wizard(card);

  const rooms = boxes(element);
  check(rooms[1]);
  check(rooms[0]);
  press(element, 'Next');

  const fieldsets = [...element.querySelectorAll('fieldset')];
  assert.deepEqual(fieldsets.map((group) => group.querySelector('legend').textContent), [
    'Second room', 'Sample room',
  ]);
  assert.ok(boxes(fieldsets[0]).every((box) => box.checked));
  const sampleDevices = boxes(fieldsets[1]);
  sampleDevices[1].checked = false;
  sampleDevices[1].dispatchEvent(new window.Event('change'));
  press(element, 'Next');

  const names = [...element.querySelectorAll('input[type="text"]')];
  assert.deepEqual(names.map((input) => input.value), ['Second room', 'Sample room']);
  names[0].value = 'Main room';
  names[0].dispatchEvent(new window.Event('input'));
  press(element, 'Move Sample room up');
  press(element, 'Next');
  press(element, 'Apply to this card');
  await settle();

  const save = saveCall(calls);
  assert.ok(save, 'the dashboard is written');
  assert.deepEqual(save, {
    type: 'lovelace/config/save',
    url_path: null,
    config: {
      title: 'Sample dashboard',
      views: [{
        title: 'Home',
        cards: [{
          type: 'custom:hestia-community',
          view_layout: { position: 'main' },
          hestia: {
            version: 3,
            rooms: [
              { id: 'area-living', label: 'Sample room', entities: ['light.example_lamp'] },
              { id: 'area-second', label: 'Main room', entities: ['switch.example_switch'] },
            ],
          },
        }],
      }],
    },
  });
  assert.match(element.querySelector('[role="status"]').textContent, /Setup saved to this dashboard/);
});

test('falls back to the editor steps when the card cannot save directly', async () => {
  const card = makeCard({ type: 'custom:hestia-community' }, adminHass());
  const element = wizard(card);
  check(boxes(element)[0]);
  press(element, 'Next');
  press(element, 'Next');
  press(element, 'Next');

  const labels = [...element.querySelectorAll('.actions button')].map((node) => node.textContent);
  assert.ok(labels.includes('Apply to this card'), 'the final button says what it does');
  assert.ok(!labels.includes('Create dashboard'), 'the final button no longer promises a dashboard');

  press(element, 'Apply to this card');
  await settle();
  const status = element.querySelector('[role="status"]').textContent;
  assert.match(status, /open Edit dashboard/);
  assert.match(status, /card's editor|add the card again/);
  assert.match(status, /press Save/);
  assert.doesNotMatch(status, /Setup applied\. Save this card/);
  assert.doesNotMatch(status, /kept|has been saved|is saved/);
});

test('localizes the apply button and the next step into Greek', async () => {
  const card = makeCard(
    { type: 'custom:hestia-community' },
    adminHass({ locale: { language: 'el' } }),
  );
  const element = wizard(card);
  check(boxes(element)[0]);
  press(element, 'Επόμενο');
  press(element, 'Επόμενο');
  press(element, 'Επόμενο');
  press(element, 'Εφαρμογή σε αυτή την κάρτα');
  await settle();
  const status = element.querySelector('[role="status"]').textContent;
  assert.match(status, /Επεξεργασία πίνακα ελέγχου/);
  assert.match(status, /Αποθήκευση/);
});

test('does not write when no device is selected', async () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const { hass, calls } = dashboardHass({ config: masonryDashboard() });
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  const element = wizard(card);
  check(boxes(element)[0]);
  press(element, 'Next');
  for (const box of boxes(element)) {
    box.checked = false;
    box.dispatchEvent(new window.Event('change'));
  }
  press(element, 'Next');
  press(element, 'Next');
  press(element, 'Apply to this card');
  await settle();
  assert.equal(calls.length, 0, 'no dashboard call is made');
  assert.equal(
    element.querySelector('[role="status"]').textContent,
    'Select at least one device before applying it to the card.',
  );
});

test('moves rooms with the order buttons and disables them at the ends', () => {
  const card = makeCard({ type: 'custom:hestia-community' }, adminHass());
  const element = wizard(card);
  const rooms = boxes(element);
  check(rooms[0]);
  check(rooms[1]);
  press(element, 'Next');
  press(element, 'Next');

  const rows = [...element.querySelectorAll('.order-row')];
  const up = (row) => row.querySelectorAll('button')[0];
  const down = (row) => row.querySelectorAll('button')[1];
  assert.equal(up(rows[0]).disabled, true);
  assert.equal(down(rows[1]).disabled, true);
  assert.equal(up(rows[0]).getAttribute('aria-label'), 'Move Sample room up');
  assert.equal(down(rows[0]).getAttribute('aria-label'), 'Move Sample room down');

  down(rows[0]).click();
  assert.deepEqual(
    [...element.querySelectorAll('input[type="text"]')].map((input) => input.value),
    ['Second room', 'Sample room'],
  );
  const moved = [...element.querySelectorAll('.order-row')];
  assert.equal(up(moved[0]).disabled, true);
  assert.equal(down(moved[1]).disabled, true);

  press(element, 'Back');
  assert.equal(element.querySelector('h2').textContent, 'Choose devices');
  assert.equal(element.querySelectorAll('fieldset').length, 2);
  press(element, 'Back');
  assert.equal(element.querySelector('h2').textContent, 'Choose rooms');
  assert.ok(boxes(element).every((box) => box.checked));
  assert.equal(element.querySelector('.actions button').disabled, false);
});

test('shows a message when no area has a compatible device', () => {
  const card = makeCard(
    { type: 'custom:hestia-community' },
    adminHass({ areas: {}, entities: {}, states: {} }),
  );
  const element = wizard(card);
  assert.equal(element.querySelectorAll('input[type="checkbox"]').length, 0);
  assert.match(element.textContent, /No rooms with compatible devices/);
});

test('localizes the wizard into Greek', () => {
  const card = makeCard({ type: 'custom:hestia-community' }, adminHass({ locale: { language: 'el' } }));
  const element = wizard(card);
  assert.equal(element.querySelector('.step').textContent, 'Βήμα 1 από 4');
  assert.equal(element.querySelector('h2').textContent, 'Επιλέξτε δωμάτια');
  assert.equal(element.querySelector('.actions button').textContent, 'Επόμενο');
});

test('keeps a configured card out of the wizard', () => {
  const card = makeCard({
    type: 'custom:hestia-community',
    hestia: {
      version: 1,
      rooms: [{ id: 'area-living', label: 'Sample room', entities: ['light.example_lamp'] }],
    },
  }, adminHass());
  assert.equal(wizard(card), null);
  assert.ok(card.shadowRoot.querySelector('.rooms'));
});

test('recovers when Home Assistant supplies the registries after an empty start', () => {
  const card = makeCard({ type: 'custom:hestia-community' });
  card.hass = { user: { is_admin: true }, areas: {}, entities: {}, devices: {}, states: {} };
  const element = wizard(card);
  assert.match(element.textContent, /No rooms with compatible devices/);

  card.hass = adminHass();
  assert.equal(wizard(card), element);
  const list = boxes(element);
  assert.equal(list.length, 2);
  assert.equal(list[0].closest('label').textContent, 'Sample room');
  assert.equal(list[1].closest('label').textContent, 'Second room');
  assert.equal(element.querySelector('.actions button').disabled, true);
});

test('keeps the wizard state when hass updates after rooms were discovered', () => {
  const card = makeCard({ type: 'custom:hestia-community' }, adminHass());
  const element = wizard(card);
  check(boxes(element)[0]);
  press(element, 'Next');
  const fieldsets = element.querySelectorAll('fieldset');
  assert.equal(fieldsets.length, 1);

  card.hass = adminHass({ states: { ...adminHass().states } });
  assert.equal(element.querySelector('h2').textContent, 'Choose devices');
  assert.equal(element.querySelectorAll('fieldset').length, 1);
  assert.equal(element, wizard(card));
});

test('writes a masonry view and leaves everything else byte-identical', async () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const { hass, calls } = dashboardHass({ config: masonryDashboard() });
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  completeWizard(card);
  await settle();

  assert.deepEqual(saveCall(calls).config, savedMasonry());
  assert.equal(wizard(card), null, 'the card leaves the wizard');
  assert.ok(card.shadowRoot.querySelector('.rooms'), 'the saved rooms are shown');
});

test('writes a sections view and leaves everything else byte-identical', async () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const config = {
    title: 'Sample dashboard',
    views: [{
      title: 'Home',
      sections: [
        { type: 'grid', cards: [{ type: 'markdown', content: 'Sample text' }] },
        { type: 'grid', cards: [{ type: 'custom:hestia-community' }, { type: 'markdown', content: 'Other text' }] },
      ],
    }],
  };
  const expected = structuredClone(config);
  expected.views[0].sections[1].cards[0] = { type: 'custom:hestia-community', hestia: sampleHestia() };

  const { hass, calls } = dashboardHass({ config });
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  completeWizard(card);
  await settle();

  assert.deepEqual(saveCall(calls).config, expected);
});

test('writes a card nested inside a stack and leaves everything else byte-identical', async () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const config = {
    title: 'Sample dashboard',
    views: [{
      title: 'Home',
      cards: [
        {
          type: 'vertical-stack',
          title: 'Sample stack',
          cards: [
            { type: 'markdown', content: 'Sample text' },
            { type: 'custom:hestia-community' },
          ],
        },
        { type: 'custom:other-card' },
      ],
    }],
  };
  const expected = structuredClone(config);
  expected.views[0].cards[0].cards[1] = { type: 'custom:hestia-community', hestia: sampleHestia() };

  const { hass, calls } = dashboardHass({ config });
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  completeWizard(card);
  await settle();

  assert.deepEqual(saveCall(calls).config, expected);
});

test('uses url_path null for the default dashboard', async () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const { hass, calls } = dashboardHass({ config: masonryDashboard() });
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  completeWizard(card);
  await settle();

  assert.equal(calls.find((call) => call.type === 'lovelace/config').url_path, null);
  assert.equal(saveCall(calls).url_path, null);
});

test('uses the dashboard url_path from the current location', async () => {
  window.happyDOM.setURL('https://example.test/sample-dashboard/0');
  const { hass, calls } = dashboardHass({ config: masonryDashboard() });
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  completeWizard(card);
  await settle();

  assert.equal(calls.find((call) => call.type === 'lovelace/config').url_path, 'sample-dashboard');
  assert.equal(saveCall(calls).url_path, 'sample-dashboard');
});

test('refuses to write when the view has no unconfigured Hestia card', async () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const config = {
    views: [{ title: 'Home', cards: [{ type: 'markdown', content: 'Sample text' }] }],
  };
  const { hass, calls } = dashboardHass({ config });
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  const element = completeWizard(card);
  await settle();

  assert.equal(saveCall(calls), undefined, 'nothing is written');
  assert.match(element.querySelector('[role="status"]').textContent, /open Edit dashboard/);
});

test('refuses to write when more than one Hestia card could be the target', async () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const config = {
    views: [{
      title: 'Home',
      cards: [
        { type: 'custom:hestia-community' },
        { type: 'vertical-stack', cards: [{ type: 'custom:hestia-community' }] },
      ],
    }],
  };
  const { hass, calls } = dashboardHass({ config });
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  const element = completeWizard(card);
  await settle();

  assert.equal(saveCall(calls), undefined, 'nothing is written');
  assert.match(element.querySelector('[role="status"]').textContent, /open Edit dashboard/);
});

test('refuses to write in YAML mode without calling save', async () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const { hass, calls } = dashboardHass({ config: masonryDashboard(), yaml: true });
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  const element = completeWizard(card);
  await settle();

  assert.equal(saveCall(calls), undefined, 'nothing is written');
  assert.equal(calls.filter((call) => call.type === 'lovelace/config').length, 1, 'the mode was checked before writing');
  assert.match(element.querySelector('[role="status"]').textContent, /open Edit dashboard/);
});

test('shows the fallback message when the dashboard save rejects', async () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const { hass, calls } = dashboardHass({ config: masonryDashboard(), failSave: true });
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  const element = completeWizard(card);
  await settle();

  assert.equal(
    calls.filter((call) => call.type === 'lovelace/config/save').length,
    1,
    'the save is attempted once and not retried',
  );
  assert.match(element.querySelector('[role="status"]').textContent, /open Edit dashboard/);
});

test('refreshes the card from the saved dashboard after a direct save', async () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const { hass, calls } = dashboardHass({
    config: masonryDashboard(),
    afterRead: (reply, all) => {
      // The first read is the target lookup; the second is the confirming read
      // after the save. Return a stored label to prove the card uses it.
      if (all.filter((call) => call.type === 'lovelace/config').length > 1) {
        reply.views[0].cards[1].hestia.rooms[0].label = 'Stored room';
      }
      return reply;
    },
  });
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  completeWizard(card);
  await settle();

  assert.equal(calls.filter((call) => call.type === 'lovelace/config').length, 2, 'the dashboard is read again');
  assert.match(card.shadowRoot.textContent, /Stored room/);
});

test('never calls the websocket for a non-admin user', () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const { hass, calls } = dashboardHass({ config: masonryDashboard(), isAdmin: false });
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  const element = wizard(card);

  assert.ok(element, 'the non-admin message is shown inside the card');
  assert.match(element.textContent, /Only a Home Assistant administrator/);
  assert.match(element.textContent, /card editor/);
  assert.equal(element.querySelectorAll('button').length, 0, 'no button that cannot work');
  assert.equal(calls.length, 0, 'no read and no write');
});

function settingsHass() {
  const hass = adminHass({
    states: {
      ...adminHass().states,
      'weather.example_home': {
        entity_id: 'weather.example_home',
        state: 'sunny',
        attributes: { friendly_name: 'Example weather' },
      },
      'todo.example_shopping': {
        entity_id: 'todo.example_shopping',
        state: '1',
        attributes: { friendly_name: 'Example shopping' },
      },
      'media_player.example_speaker': {
        entity_id: 'media_player.example_speaker',
        state: 'idle',
        attributes: { friendly_name: 'Example speaker' },
      },
      'input_boolean.example_house_empty': {
        entity_id: 'input_boolean.example_house_empty',
        state: 'off',
        attributes: { friendly_name: 'Example house empty' },
      },
      'person.example_mike': {
        entity_id: 'person.example_mike',
        state: 'home',
        attributes: { friendly_name: 'Sample person' },
      },
      'sensor.example_battery': {
        entity_id: 'sensor.example_battery',
        state: '20',
        attributes: { friendly_name: 'Example battery', device_class: 'battery' },
      },
      'binary_sensor.example_door': {
        entity_id: 'binary_sensor.example_door',
        state: 'off',
        attributes: { friendly_name: 'Example door', device_class: 'door' },
      },
    },
  });
  return hass;
}

function setting(element, label) {
  const row = [...element.querySelectorAll('.settings-row')]
    .find((node) => node.querySelector('span')?.textContent === label);
  assert.ok(row, `setting ${label} exists`);
  return row.querySelector('select, input, textarea');
}

function choose(control, value) {
  control.value = value;
  control.dispatchEvent(new window.Event('change'));
}

function type(control, value) {
  control.value = value;
  control.dispatchEvent(new window.Event('input'));
}

test('collects the app settings into a version 3 configuration', async () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const { hass, calls } = dashboardHass({ config: masonryDashboard() });
  Object.assign(hass, settingsHass());
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  const element = wizard(card);

  check(boxes(element)[0]);
  press(element, 'Next');
  press(element, 'Next');
  press(element, 'Next');
  assert.equal(element.querySelector('.step').textContent, 'Step 4 of 4');
  assert.equal(element.querySelector('h2').textContent, 'App settings');

  choose(setting(element, 'Weather entity'), 'weather.example_home');
  choose(setting(element, 'Theme'), 'olive');
  choose(setting(element, 'Shopping list'), 'todo.example_shopping');
  choose(setting(element, 'Media player'), 'media_player.example_speaker');
  choose(setting(element, '"House empty" entity'), 'input_boolean.example_house_empty');
  type(setting(element, 'Announcement target'), 'notify.example_phone');
  type(setting(element, 'Announcement phrases, one per line'), 'Dinner is ready\nLights out');
  type(setting(element, 'Watch list (entity IDs, comma separated)'), 'sensor.example_battery, binary_sensor.example_door');

  press(element, 'Add mood');
  press(element, 'Add mood');
  const moods = [...element.querySelectorAll('.mood-row')];
  assert.equal(moods.length, 2);
  const first = moods[0].querySelectorAll('input');
  type(first[0], 'Reading');
  type(first[1], 'mdi:book-open');
  type(first[2], '#a33d12');
  type(first[3], 'light.turn_on');
  const second = moods[1].querySelectorAll('input');
  type(second[0], 'Evening');
  type(second[1], 'mdi:weather-sunset');
  type(second[2], '#5f5144');
  choose(moods[1].querySelector('select'), 'script');
  type(second[3], 'script.example_evening');
  second[4].checked = true;
  second[4].dispatchEvent(new window.Event('change'));

  choose(setting(element, 'Person entity'), 'person.example_mike');
  type(setting(element, 'Home Assistant user'), 'Sample user');

  press(element, 'Apply to this card');
  await settle();
  const save = saveCall(calls);
  assert.ok(save, 'the dashboard is written');
  assert.deepEqual(save.config.views[0].cards[1].hestia, {
    version: 3,
    rooms: [
      { id: 'area-living', label: 'Sample room', entities: ['light.example_lamp', 'sensor.example_temperature'] },
    ],
    weather: 'weather.example_home',
    theme: 'olive',
    shoppingList: 'todo.example_shopping',
    mediaPlayer: 'media_player.example_speaker',
    houseEmpty: 'input_boolean.example_house_empty',
    announcements: { target: 'notify.example_phone', phrases: ['Dinner is ready', 'Lights out'] },
    moods: [
      { name: 'Reading', icon: 'mdi:book-open', colour: '#a33d12', service: 'light.turn_on' },
      { name: 'Evening', icon: 'mdi:weather-sunset', colour: '#5f5144', script: 'script.example_evening', confirm: true },
    ],
    watchList: ['sensor.example_battery', 'binary_sensor.example_door'],
    presence: { person: 'person.example_mike', user: 'Sample user' },
  });
});

test('leaves every optional setting out when it is not chosen', async () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const { hass, calls } = dashboardHass({ config: masonryDashboard() });
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  const element = wizard(card);
  check(boxes(element)[0]);
  press(element, 'Next');
  press(element, 'Next');
  press(element, 'Next');
  press(element, 'Apply to this card');
  await settle();
  const hestia = saveCall(calls).config.views[0].cards[1].hestia;
  assert.deepEqual(hestia, {
    version: 3,
    rooms: [
      { id: 'area-living', label: 'Sample room', entities: ['light.example_lamp', 'sensor.example_temperature'] },
    ],
  });
});

test('opens an existing version 2 setup with its rooms and settings pre-filled', () => {
  const element = document.createElement('hestia-community-onboarding');
  element.mode = 'editor';
  element.config = {
    type: 'custom:hestia-community',
    hestia: {
      version: 2,
      rooms: [{ id: 'area-living', label: 'Sample room', entities: ['light.example_lamp'] }],
      theme: 'aegean',
      weather: 'weather.example_home',
    },
  };
  element.hass = settingsHass();
  document.body.append(element);
  assert.equal(boxes(element).length, 1);
  assert.equal(boxes(element)[0].checked, true);
  press(element, 'Next');
  assert.ok(boxes(element).every((box) => box.checked));
  press(element, 'Next');
  assert.equal(element.querySelector('input[type="text"]').value, 'Sample room');
  press(element, 'Next');
  assert.equal(setting(element, 'Theme').value, 'aegean');
  assert.equal(setting(element, 'Weather entity').value, 'weather.example_home');
});

test('refuses invalid app settings with the validation message', async () => {
  window.happyDOM.setURL('https://example.test/lovelace/0');
  const { hass, calls } = dashboardHass({ config: masonryDashboard() });
  const card = makeCard({ type: 'custom:hestia-community' }, hass);
  const element = wizard(card);
  check(boxes(element)[0]);
  press(element, 'Next');
  press(element, 'Next');
  press(element, 'Next');
  type(setting(element, 'Watch list (entity IDs, comma separated)'), 'Battery');
  press(element, 'Apply to this card');
  await settle();
  assert.equal(calls.length, 0);
  assert.match(element.querySelector('[role="status"]').textContent, /entity IDs/);
});
