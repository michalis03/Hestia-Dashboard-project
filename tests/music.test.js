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

const { createShell } = await import('../src/shell.js');

const playerId = 'media_player.example_player';

const player = {
  entity_id: playerId,
  state: 'playing',
  attributes: {
    friendly_name: 'Example player',
    media_title: 'Sample song',
    media_artist: 'Sample artist',
    media_album_name: 'Sample album',
    entity_picture: '/local/artwork.jpg',
    volume_level: 0.4,
    volume_step: 0.1,
    source_list: ['Radio', 'Bluetooth'],
    source: 'Radio',
  },
};

function hass(states, extra = {}) {
  return {
    states,
    user: { name: 'Sample user' },
    locale: { language: 'en' },
    formatEntityState: (entity) => entity.state,
    callService: (...args) => calls.push(args),
    ...extra,
  };
}

const calls = [];

function makeShell(hestiaExtra, hassObject) {
  calls.length = 0;
  return createShell({
    hass: hassObject,
    hestia: { version: 3, ...hestiaExtra },
    view: 'music',
  });
}

function music(shell) {
  return shell.root.querySelector('#hestia-panel-music .music-tab');
}

function button(shell, label) {
  return [...music(shell).querySelectorAll('button')]
    .find((node) => node.getAttribute('aria-label') === label);
}

test('renders the now-playing block and calls the transport services', () => {
  const shell = makeShell({ mediaPlayer: playerId }, hass({ [playerId]: player }));
  const panel = music(shell);
  assert.equal(panel.querySelector('.music-title').textContent, 'Sample song');
  assert.equal(panel.querySelector('.music-artist').textContent, 'Sample artist');
  assert.equal(panel.querySelector('.music-album').textContent, 'Sample album');
  assert.equal(panel.querySelector('.music-state').textContent, 'playing');
  assert.equal(panel.querySelector('.music-artwork').getAttribute('src'), '/local/artwork.jpg');

  button(shell, 'Previous track').click();
  button(shell, 'Play or pause').click();
  button(shell, 'Next track').click();
  assert.deepEqual(calls, [
    ['media_player', 'media_previous_track', { entity_id: playerId }],
    ['media_player', 'media_play_pause', { entity_id: playerId }],
    ['media_player', 'media_next_track', { entity_id: playerId }],
  ]);
});

test('volume respects the reported limits', () => {
  const shell = makeShell({ mediaPlayer: playerId }, hass({ [playerId]: player }));
  const input = music(shell).querySelector('.music-volume');
  assert.equal(input.value, '40');

  input.value = '150';
  input.dispatchEvent(new window.Event('change'));
  input.value = '0';
  input.dispatchEvent(new window.Event('change'));

  assert.deepEqual(calls, [
    ['media_player', 'volume_set', { entity_id: playerId, volume_level: 1 }],
    ['media_player', 'volume_set', { entity_id: playerId, volume_level: 0 }],
  ]);
});

test('the source selector appears only with source_list and calls select_source', () => {
  const shell = makeShell({ mediaPlayer: playerId }, hass({ [playerId]: player }));
  const select = music(shell).querySelector('.music-source');
  assert.equal(select.closest('.music-row').hidden, false);
  assert.deepEqual([...select.options].map((option) => option.textContent), ['Radio', 'Bluetooth']);
  select.value = 'Bluetooth';
  select.dispatchEvent(new window.Event('change'));
  assert.deepEqual(calls, [
    ['media_player', 'select_source', { entity_id: playerId, source: 'Bluetooth' }],
  ]);

  const without = { ...player, attributes: { ...player.attributes, source_list: undefined } };
  const bare = makeShell({ mediaPlayer: playerId }, hass({ [playerId]: without }));
  assert.equal(music(bare).querySelector('.music-source').closest('.music-row').hidden, true);
});

test('a player without volume_level hides the volume row', () => {
  const silent = { ...player, attributes: { ...player.attributes, volume_level: undefined } };
  const shell = makeShell({ mediaPlayer: playerId }, hass({ [playerId]: silent }));
  assert.equal(music(shell).querySelector('.music-volume').closest('.music-row').hidden, true);
});

test('no artwork means no image node, and later artwork adds one', () => {
  const bare = { ...player, attributes: { ...player.attributes, entity_picture: undefined } };
  const shell = makeShell({ mediaPlayer: playerId }, hass({ [playerId]: bare }));
  assert.equal(music(shell).querySelector('.music-artwork'), null);

  shell.update(hass({ [playerId]: player }));
  assert.equal(music(shell).querySelectorAll('.music-artwork').length, 1);
});

test('a missing or unconfigured player shows the empty or unavailable state', () => {
  const unconfigured = makeShell({}, hass({}));
  const empty = music(unconfigured).querySelector('.music-empty');
  assert.equal(empty.hidden, false);
  assert.match(empty.textContent, /No media player is configured/);
  assert.equal(music(unconfigured).querySelector('.music-card').hidden, true);

  const missing = makeShell({ mediaPlayer: playerId }, hass({}));
  assert.match(music(missing).querySelector('.music-empty').textContent, /unavailable/);
  assert.equal(music(missing).querySelector('.music-card').hidden, true);

  const offline = { ...player, state: 'unavailable' };
  const unavailable = makeShell({ mediaPlayer: playerId }, hass({ [playerId]: offline }));
  assert.match(music(unavailable).querySelector('.music-empty').textContent, /unavailable/);

  shellNoThrow(missing, unavailable);
});

function shellNoThrow(...shells) {
  assert.ok(shells.every((shell) => shell.root.querySelector('#hestia-panel-music')));
}

test('localizes the Music tab into Greek', () => {
  const shell = makeShell({ mediaPlayer: playerId }, hass({ [playerId]: player }, {
    locale: { language: 'el' },
  }));
  const panel = music(shell);
  assert.equal(panel.querySelector('h2').textContent, 'Μουσική');
  assert.equal(button(shell, 'Προηγούμενο κομμάτι') !== undefined, true);
  assert.equal(panel.querySelector('.music-volume').closest('.music-row').querySelector('span').textContent, 'Ένταση');
});
