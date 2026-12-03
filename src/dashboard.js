import { cardType } from './config.js';

// A card can write a setup back to the dashboard it lives in, but only through
// the Lovelace websocket API and only when the target card can be identified
// without guessing. This module holds that lookup, kept free of DOM code so the
// rules can be tested directly.

const stacks = new Set(['vertical-stack', 'horizontal-stack']);

// Dashboard reads return fresh objects, so a card cannot be found by identity.
// Compare the plain configuration instead; key order differs between writes on
// some Home Assistant versions.
function sameConfig(left, right) {
  if (left === right) return true;
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') {
    return false;
  }
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;
  return leftKeys.every((key) => Object.hasOwn(right, key) && sameConfig(left[key], right[key]));
}

// The default dashboard lives under /lovelace/; every other dashboard uses its
// url_path as the first path segment. `null` is what `lovelace/config` expects
// for the default dashboard. A missing view segment means the first view.
export function dashboardPath(location) {
  const segments = String(location?.pathname ?? '').split('/').filter(Boolean);
  if (!segments.length || segments[0] === 'lovelace') {
    return { urlPath: null, viewPath: segments[1] ?? '0' };
  }
  return { urlPath: segments[0], viewPath: segments[1] ?? '0' };
}

// `lovelace/config` returns the raw dashboard configuration. Accept the
// `{ config, mode }` envelope too, so a mode reported alongside the config is
// not lost. Anything else is treated as the raw configuration.
export function readResponse(read) {
  if (read && typeof read === 'object' && read.config && Array.isArray(read.config.views)) {
    return { config: read.config, mode: read.mode };
  }
  return { config: read, mode: undefined };
}

// A YAML-mode dashboard has no stored configuration to write into. Home
// Assistant reports the mode separately for the default and custom dashboards;
// when it does not, the save itself will be rejected and the caller falls back.
export function dashboardMode(hass, urlPath, read) {
  if (read?.mode) return read.mode;
  const lovelace = hass?.config?.lovelace;
  if (!lovelace) return undefined;
  if (urlPath === null) return lovelace.mode;
  const dashboards = Array.isArray(lovelace.dashboards) ? lovelace.dashboards : [];
  return dashboards.find((entry) => (entry?.url_path ?? null) === urlPath)?.mode;
}

export function findView(config, viewPath) {
  const views = Array.isArray(config?.views) ? config.views : [];
  if (!views.length) return undefined;
  const named = views.find((view) => view?.path !== undefined && String(view.path) === viewPath);
  if (named) return named;
  if (/^\d+$/.test(viewPath)) {
    const indexed = views[Number(viewPath)];
    if (indexed && indexed.path === undefined) return indexed;
  }
  // A single view with no path of its own can only be the current one.
  if (views.length === 1 && views[0]?.path === undefined) return views[0];
  return undefined;
}

function atPath(root, path) {
  let node = root;
  for (const key of path) {
    if (node === null || typeof node !== 'object') return undefined;
    node = node[key];
  }
  return node;
}

// Every Hestia card in the view, with the path that leads back to it. Cards are
// searched in `cards[]`, in `sections[].cards[]`, and inside stack cards. The
// path is made of array keys only, so it still resolves in a fresh read of the
// saved dashboard.
export function hestiaCards(view) {
  const found = [];
  const walk = (owner, base) => {
    if (!Array.isArray(owner?.cards)) return;
    owner.cards.forEach((card, index) => {
      if (!card || typeof card !== 'object') return;
      const path = [...base, 'cards', index];
      if (card.type === cardType) found.push({ config: card, path });
      else if (stacks.has(card.type) && Array.isArray(card.cards)) walk(card, path);
    });
  };
  walk(view, []);
  if (Array.isArray(view?.sections)) {
    view.sections.forEach((section, index) => walk(section, ['sections', index]));
  }
  return found;
}

// Writes a completed setup into the one Hestia card in the current view that
// has no configuration. `options.current` targets an already configured card
// instead, matched by the configuration the caller is rendering, so the plan
// editor can save from the House tab. Every refusal leaves the dashboard
// untouched: nothing is written, and the caller shows the editor instructions.
export async function saveSetup(hass, setup, options = {}) {
  if (hass?.user?.is_admin !== true) return { ok: false, reason: 'not-admin' };
  if (typeof hass?.callWS !== 'function') return { ok: false, reason: 'unsupported' };

  const location = options.location ?? globalThis.location ?? globalThis.window?.location;
  const { urlPath, viewPath } = dashboardPath(location);

  let read;
  try {
    read = await hass.callWS({ type: 'lovelace/config', url_path: urlPath });
  } catch {
    return { ok: false, reason: 'read-failed' };
  }

  const { config, mode } = readResponse(read);
  if (dashboardMode(hass, urlPath, { mode }) === 'yaml') {
    return { ok: false, reason: 'yaml-mode' };
  }

  const view = findView(config, viewPath);
  if (!view) return { ok: false, reason: 'view-not-found' };

  const candidates = hestiaCards(view).filter(({ config: card }) => (options.current
    ? card.hestia !== undefined && sameConfig(card, options.current)
    : card.hestia === undefined));
  if (candidates.length !== 1) return { ok: false, reason: 'card-not-unique' };

  const [{ path }] = candidates;
  const saved = { ...atPath(view, path), type: cardType, hestia: setup.hestia };
  atPath(view, path.slice(0, -1))[path[path.length - 1]] = saved;

  try {
    await hass.callWS({ type: 'lovelace/config/save', url_path: urlPath, config });
  } catch {
    return { ok: false, reason: 'save-failed' };
  }

  // Show what the dashboard stored rather than the copy that was sent. If the
  // confirming read fails, the save still succeeded, so use the written card.
  try {
    const again = readResponse(await hass.callWS({ type: 'lovelace/config', url_path: urlPath })).config;
    const savedView = findView(again, viewPath);
    const stored = savedView && atPath(savedView, path);
    if (stored && stored.type === cardType) return { ok: true, config: stored };
  } catch {
    // The save itself succeeded.
  }
  return { ok: true, config: saved };
}
