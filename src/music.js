// The Music tab: control for the one media_player chosen in the configuration.
// Only the entity's own reported services are called; artwork is shown only
// from the URL the entity itself provides.
import { h } from './dom.js';
import { localize } from './localize.js';

const musicStyles = `
  .music-tab { display: grid; gap: 12px; }
  .music-tab h2 { margin: 0; }
  .music-empty { margin: 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
  .music-empty[hidden] { display: none; }
  .music-card { display: grid; gap: 12px; padding: 16px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: var(--hestia-radius, var(--ha-card-border-radius, 12px)); background: var(--hestia-surface, var(--secondary-background-color, #f5f5f5)); color: var(--hestia-text, var(--primary-text-color, #212121)); }
  .music-card[hidden] { display: none; }
  .music-now { display: flex; gap: 12px; align-items: center; min-width: 0; }
  .music-artwork { width: 72px; height: 72px; flex: none; border-radius: 8px; object-fit: cover; background: var(--hestia-background, var(--card-background-color, #fff)); }
  .music-text { display: grid; gap: 2px; min-width: 0; }
  .music-title { margin: 0; font-size: 1.05rem; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .music-artist, .music-album, .music-state { margin: 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .music-artist[hidden], .music-album[hidden] { display: none; }
  .music-controls { display: flex; flex-wrap: wrap; gap: 8px; }
  .music-control { display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 50%; background: var(--hestia-background, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); cursor: pointer; }
  .music-control:disabled { cursor: default; opacity: 0.5; }
  .music-control:focus-visible, .music-row input:focus-visible, .music-row select:focus-visible { outline: 2px solid var(--hestia-accent, var(--primary-color, #03a9f4)); outline-offset: 2px; }
  .music-row { display: grid; grid-template-columns: 6rem minmax(0, 1fr); align-items: center; gap: 8px; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
  .music-row[hidden] { display: none; }
  .music-row input[type="range"] { width: 100%; accent-color: var(--hestia-accent, var(--primary-color, #03a9f4)); }
  .music-row select { padding: 4px 6px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 6px; background: var(--hestia-background, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); font: inherit; }
`;

function clampedVolume(raw, entity) {
  const value = Number(raw) / 100;
  const maximum = 1;
  const minimum = 0;
  const level = Math.min(maximum, Math.max(minimum, Number.isFinite(value) ? value : minimum));
  const step = entity?.attributes?.volume_step;
  if (typeof step === 'number' && step > 0) {
    // The entity's own step is the granularity it reports for volume changes.
    return Number((Math.round(level / step) * step).toFixed(4));
  }
  return Number(level.toFixed(4));
}

/**
 * Build the Music tab. One media_player, chosen in `hestia.mediaPlayer`, is
 * shown; without one the tab explains that nothing is configured.
 */
export function createMusicTab({ hass, hestia = {} } = {}) {
  let currentHass = hass;

  const heading = h('h2', {}, localize(currentHass, 'shell.tabMusic'));
  const empty = h('p', { class: 'music-empty' });

  const artworkSlot = h('div', { class: 'music-now-art' });
  const title = h('p', { class: 'music-title' });
  const artist = h('p', { class: 'music-artist', hidden: true });
  const album = h('p', { class: 'music-album', hidden: true });
  const state = h('p', { class: 'music-state' });
  const nowPlaying = h(
    'section',
    { class: 'music-now' },
    artworkSlot,
    h('div', { class: 'music-text' }, title, artist, album, state),
  );

  const playPause = h(
    'button',
    { type: 'button', class: 'music-control' },
    h('ha-icon', { icon: 'mdi:play-pause', 'aria-hidden': 'true' }),
  );
  const previous = h(
    'button',
    { type: 'button', class: 'music-control' },
    h('ha-icon', { icon: 'mdi:skip-previous', 'aria-hidden': 'true' }),
  );
  const next = h(
    'button',
    { type: 'button', class: 'music-control' },
    h('ha-icon', { icon: 'mdi:skip-next', 'aria-hidden': 'true' }),
  );
  const controls = h('div', { class: 'music-controls' }, previous, playPause, next);

  const volume = h('input', { type: 'range', min: '0', max: '100', step: '5', class: 'music-volume' });
  const volumeRow = h(
    'label',
    { class: 'music-row', hidden: true },
    h('span', {}, localize(currentHass, 'music.volume')),
    volume,
  );
  const source = h('select', { class: 'music-source' });
  const sourceRow = h(
    'label',
    { class: 'music-row', hidden: true },
    h('span', {}, localize(currentHass, 'music.source')),
    source,
  );

  const card = h(
    'section',
    { class: 'music-card', hidden: true },
    nowPlaying,
    controls,
    volumeRow,
    sourceRow,
  );
  const root = h('section', { class: 'music-tab' }, h('style', { text: musicStyles }), heading, empty, card);

  let artwork;

  function call(service, data) {
    currentHass?.callService('media_player', service, data);
  }

  playPause.addEventListener('click', () => {
    if (hestia.mediaPlayer) call('media_play_pause', { entity_id: hestia.mediaPlayer });
  });
  previous.addEventListener('click', () => {
    if (hestia.mediaPlayer) call('media_previous_track', { entity_id: hestia.mediaPlayer });
  });
  next.addEventListener('click', () => {
    if (hestia.mediaPlayer) call('media_next_track', { entity_id: hestia.mediaPlayer });
  });
  volume.addEventListener('change', () => {
    if (!hestia.mediaPlayer) return;
    const entity = currentHass?.states?.[hestia.mediaPlayer];
    call('volume_set', { entity_id: hestia.mediaPlayer, volume_level: clampedVolume(volume.value, entity) });
  });
  source.addEventListener('change', () => {
    if (hestia.mediaPlayer) call('select_source', { entity_id: hestia.mediaPlayer, source: source.value });
  });

  function setArtwork(url) {
    if (!url) {
      artwork?.remove();
      artwork = undefined;
      return;
    }
    if (!artwork) {
      artwork = h('img', { class: 'music-artwork', alt: '', loading: 'lazy' });
      artworkSlot.append(artwork);
    }
    if (artwork.getAttribute('src') !== url) artwork.setAttribute('src', url);
  }

  function update(nextHass) {
    currentHass = nextHass;
    heading.textContent = localize(nextHass, 'shell.tabMusic');
    volumeRow.querySelector('span').textContent = localize(nextHass, 'music.volume');
    sourceRow.querySelector('span').textContent = localize(nextHass, 'music.source');

    const playerId = hestia.mediaPlayer;
    const entity = playerId ? nextHass?.states?.[playerId] : undefined;
    if (!playerId) {
      empty.hidden = false;
      empty.textContent = localize(nextHass, 'music.notConfigured');
      card.hidden = true;
      return;
    }
    if (!entity || entity.state === 'unavailable') {
      empty.hidden = false;
      empty.textContent = localize(nextHass, 'music.unavailable');
      card.hidden = true;
      return;
    }
    empty.hidden = true;
    empty.textContent = '';
    card.hidden = false;

    const attributes = entity.attributes ?? {};
    title.textContent = attributes.media_title ?? localize(nextHass, 'music.noTrack');
    artist.hidden = !attributes.media_artist;
    artist.textContent = attributes.media_artist ?? '';
    album.hidden = !attributes.media_album_name;
    album.textContent = attributes.media_album_name ?? '';
    state.textContent = typeof nextHass?.formatEntityState === 'function'
      ? (nextHass.formatEntityState(entity) ?? entity.state)
      : entity.state;
    setArtwork(attributes.entity_picture);

    const unavailable = entity.state === 'unavailable';
    for (const button of [previous, playPause, next]) button.disabled = unavailable;
    previous.setAttribute('aria-label', localize(nextHass, 'music.previous'));
    playPause.setAttribute('aria-label', localize(nextHass, 'music.playPause'));
    next.setAttribute('aria-label', localize(nextHass, 'music.next'));

    const level = attributes.volume_level;
    volumeRow.hidden = level === undefined || level === null;
    if (!volumeRow.hidden) {
      const step = attributes.volume_step;
      volume.step = typeof step === 'number' && step > 0 ? String(Math.round(step * 100)) : '5';
      volume.value = String(Math.round(Number(level) * 100));
      volume.setAttribute('aria-label', localize(nextHass, 'music.volume'));
    }

    const sources = Array.isArray(attributes.source_list) ? attributes.source_list : [];
    sourceRow.hidden = sources.length === 0;
    if (!sourceRow.hidden) {
      const signature = sources.join(' ');
      if (source.dataset.options !== signature) {
        source.replaceChildren(...sources.map((entry) => h('option', { value: entry }, entry)));
        source.dataset.options = signature;
      }
      if (sources.includes(attributes.source)) source.value = attributes.source;
      source.setAttribute('aria-label', localize(nextHass, 'music.source'));
    }
  }

  update(hass);
  return { root, update };
}
