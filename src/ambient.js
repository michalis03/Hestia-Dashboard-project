// Ambient mode: a dimmed, full-screen view for a wall tablet. The card decides
// whether it is allowed; this module owns the overlay, the idle timer and the
// wake-on-touch behaviour.
import { h } from './dom.js';
import { localize } from './localize.js';
import { clockDate, clockTime } from './shell.js';

// A wall tablet is a coarse-pointer screen at least this wide. A fine pointer
// never qualifies on its own, so an ordinary desktop stays normal.
export const ambientMinWidth = 1024;
export const ambientDefaultIdleSeconds = 120;

const ambientStyles = `
  .ambient { position: fixed; inset: 0; z-index: 2147483000; display: grid; place-content: center; gap: 8px; padding: 32px; text-align: center; background: var(--hestia-background, var(--card-background-color, #000)); color: var(--hestia-text, var(--primary-text-color, #fff)); }
  .ambient[hidden] { display: none; }
  .ambient-time { margin: 0; font-size: clamp(3rem, 12vw, 8rem); line-height: 1; font-family: var(--hestia-font-display); font-variant-numeric: tabular-nums; }
  .ambient-date { margin: 0; font-size: 1.25rem; color: var(--hestia-muted, var(--secondary-text-color, #aaa)); }
  .ambient-weather { margin: 0; font-size: 1.25rem; color: var(--hestia-muted, var(--secondary-text-color, #aaa)); }
  .ambient-weather[hidden] { display: none; }
  .ambient-wake { margin: 16px 0 0; font-size: 0.9rem; color: var(--hestia-muted, var(--secondary-text-color, #888)); }
`;

/** The configured mode and idle period, with the defaults filled in. */
export function resolveAmbient(value) {
  return {
    mode: value?.mode ?? 'auto',
    idleSeconds: value?.idleSeconds ?? ambientDefaultIdleSeconds,
  };
}

/** The automatic decision: a coarse pointer on a wide screen. */
export function automaticAmbient(coarsePointer, width) {
  return coarsePointer === true && Number(width) >= ambientMinWidth;
}

/** The automatic decision unless the setting forces the mode on or off. */
export function ambientEnabled(value, coarsePointer, width) {
  const { mode } = resolveAmbient(value);
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return automaticAmbient(coarsePointer, width);
}

/** True only when an empty-house entity is configured and says "on". */
export function houseIsEmpty(hass, hestia) {
  const entityId = hestia?.houseEmpty;
  if (entityId === undefined) return false;
  return hass?.states?.[entityId]?.state === 'on';
}

/** Ambient mode is allowed when its decision says so and the house is not empty. */
export function ambientAllowed(value, coarsePointer, width, hass, hestia) {
  return ambientEnabled(value, coarsePointer, width) && !houseIsEmpty(hass, hestia);
}

function formattedState(hass, entity) {
  if (!entity) return undefined;
  return typeof hass?.formatEntityState === 'function'
    ? hass.formatEntityState(entity)
    : entity.state;
}

/**
 * Build the ambient overlay. `update(hass, enabled)` re-renders the clock and
 * starts the idle timer when the card allows the mode; `schedule` and `cancel`
 * exist so tests can drive the timer without waiting.
 */
export function createAmbient({
  hass,
  hestia = {},
  idleSeconds = ambientDefaultIdleSeconds,
  schedule = (callback, delay) => setTimeout(callback, delay),
  cancel = (id) => clearTimeout(id),
} = {}) {
  let currentHass = hass;
  let enabled = false;
  let active = false;
  let timer;
  let connected = false;
  const idleMs = Math.max(0, idleSeconds) * 1000;

  const time = h('p', { class: 'ambient-time' });
  const date = h('p', { class: 'ambient-date' });
  const weatherLine = h('p', { class: 'ambient-weather', hidden: true });
  const wakeHint = h('p', { class: 'ambient-wake' });
  const root = h(
    'div',
    {
      class: 'ambient',
      role: 'dialog',
      hidden: true,
      onpointerdown: () => onInput(),
      onkeydown: () => onInput(),
    },
    h('style', { text: ambientStyles }),
    time,
    date,
    weatherLine,
    wakeHint,
  );

  function render(now = new Date()) {
    const language = currentHass?.locale?.language;
    time.textContent = clockTime(now, language);
    date.textContent = clockDate(now, language);
    wakeHint.textContent = localize(currentHass, 'ambient.wake');
    root.setAttribute('aria-label', localize(currentHass, 'ambient.label'));
    const weather = currentHass?.states?.[hestia.weather];
    weatherLine.hidden = !weather;
    weatherLine.textContent = weather ? formattedState(currentHass, weather) ?? '' : '';
  }

  function clearTimer() {
    if (timer !== undefined) {
      cancel(timer);
      timer = undefined;
    }
  }

  function show() {
    if (active) return;
    active = true;
    root.hidden = false;
    render();
  }

  function wake() {
    if (!active) return;
    active = false;
    root.hidden = true;
    arm();
  }

  function arm() {
    clearTimer();
    if (!enabled || active) return;
    timer = schedule(() => {
      timer = undefined;
      if (enabled) show();
    }, idleMs);
  }

  function onInput() {
    if (active) wake();
    else arm();
  }

  function update(nextHass, nextEnabled, now = new Date()) {
    currentHass = nextHass;
    render(now);
    const changed = nextEnabled === true && enabled === false;
    enabled = nextEnabled === true;
    if (!enabled) {
      clearTimer();
      if (active) {
        active = false;
        root.hidden = true;
      }
      return;
    }
    if (active) return;
    if (changed || timer === undefined) arm();
  }

  function connect() {
    if (connected) return;
    connected = true;
    document.addEventListener('pointerdown', onInput);
    document.addEventListener('keydown', onInput);
  }

  function disconnect() {
    if (!connected) return;
    connected = false;
    document.removeEventListener('pointerdown', onInput);
    document.removeEventListener('keydown', onInput);
    clearTimer();
  }

  function destroy() {
    disconnect();
    active = false;
    root.hidden = true;
  }

  render();

  return {
    root,
    update,
    show,
    wake,
    connect,
    disconnect,
    destroy,
    get active() {
      return active;
    },
    get idleMs() {
      return idleMs;
    },
  };
}
