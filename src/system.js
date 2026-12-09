// The System tab: automations with their two times, update entities, and the
// optional backup and network sections. No explanation text is ever rendered.
import { h } from './dom.js';
import { localize } from './localize.js';

// A rejected or elapsed read is not retried on every state update; the config
// endpoint is admin-only and a failing read should not become a request loop.
const retryInterval = 60_000;

const systemStyles = `
  .system-tab { display: grid; gap: 12px; }
  .system-tab h2 { margin: 0; }
  .system-section { display: grid; gap: 8px; padding: 16px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: var(--hestia-radius, var(--ha-card-border-radius, 12px)); background: var(--hestia-surface, var(--secondary-background-color, #f5f5f5)); }
  .system-section h3 { margin: 0; font-size: 1rem; }
  .system-list { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
  .system-empty { margin: 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
  .system-empty[hidden], .system-section[hidden], .system-list[hidden] { display: none; }
  .system-row { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; padding: 8px 10px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 8px; background: var(--hestia-background, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); }
  .system-name { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
  .system-times { color: var(--hestia-muted, var(--secondary-text-color, #555)); font-variant-numeric: tabular-nums; white-space: nowrap; }
`;

function entityName(entity, id) {
  return entity?.attributes?.friendly_name ?? id;
}

function formatTime(hass, value) {
  if (value === undefined || value === null || value === '') return '—';
  const date = new Date(typeof value === 'number' ? value * 1000 : value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(hass?.locale?.language ?? undefined, {
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formattedState(hass, entity) {
  if (!entity) return undefined;
  return typeof hass?.formatEntityState === 'function'
    ? hass.formatEntityState(entity)
    : entity.state;
}

/** Build the System tab. Automations and updates always; backups and network
 * only when their entities are discovered. */
export function createSystemTab({ hass } = {}) {
  let currentHass = hass;
  const nextRuns = new Map();
  const pending = new Set();

  const heading = h('h2', {}, localize(currentHass, 'shell.tabSystem'));

  const automationList = h('ul', { class: 'system-list' });
  const automationEmpty = h('p', { class: 'system-empty' });
  const automationSection = h(
    'section',
    { class: 'system-section system-automations' },
    h('h3', {}, localize(currentHass, 'system.automationsTitle')),
    automationEmpty,
    automationList,
  );

  const updateList = h('ul', { class: 'system-list' });
  const updateSection = h(
    'section',
    { class: 'system-section system-updates' },
    h('h3', {}, localize(currentHass, 'system.updatesTitle')),
    updateList,
  );

  const root = h(
    'section',
    { class: 'system-tab' },
    h('style', { text: systemStyles }),
    heading,
    automationSection,
    updateSection,
  );

  const rowNodes = new Map();
  let backupSection;
  let backupList;
  let networkSection;
  let networkList;

  function automationRow(id, entity) {
    const name = h('span', { class: 'system-name' });
    const next = h('span', { class: 'system-next' });
    const last = h('span', { class: 'system-last' });
    const times = h('span', { class: 'system-times' }, next, ' · ', last);
    const row = h('li', { class: 'system-row' }, name, times);
    rowNodes.set(id, { row, name, next, last });
    return { row, name, next, last };
  }

  function isPast(value) {
    if (!value) return false;
    // `formatTime` treats numbers as Unix seconds; mirror that here so a
    // seconds-based `next_run` is not mistaken for a 1970 timestamp.
    const date = new Date(typeof value === 'number' ? value * 1000 : value);
    return !Number.isNaN(date.getTime()) && date.getTime() <= Date.now();
  }

  // A cached next-run is only trusted until the automation triggers, the
  // cached time passes, or a request is rejected. Then the config is read
  // again; `pending` keeps repeated `hass` updates from queueing requests.
  function needsNextRun(automationId, entity, now) {
    const entry = nextRuns.get(automationId);
    if (!entry) return true;
    if (entry.lastTriggered !== entity.attributes?.last_triggered) return true;
    if (entry.rejected || isPast(entry.value)) {
      return now - (entry.checkedAt ?? 0) >= retryInterval;
    }
    return false;
  }

  function refreshNextRunText(id, automationId) {
    const node = rowNodes.get(id);
    if (!node) return;
    const text = formatTime(currentHass, nextRuns.get(automationId)?.value);
    node.next.textContent = text;
    node.next.setAttribute(
      'aria-label',
      localize(currentHass, 'system.timeWithLabel', {
        label: localize(currentHass, 'system.nextRun'),
        time: text,
      }),
    );
  }

  function requestNextRun(id, entity) {
    const automationId = entity?.attributes?.id;
    if (!automationId || pending.has(automationId)) return;
    // The automation config endpoint is admin-only; without an administrator
    // the row keeps its honest dash instead of repeating a 401.
    if (currentHass?.user?.is_admin === false) return;
    if (!needsNextRun(automationId, entity, Date.now())) return;
    if (typeof currentHass?.callApi !== 'function') return;
    const lastTriggered = entity.attributes?.last_triggered;
    pending.add(automationId);
    currentHass.callApi('GET', `config/automation/config/${encodeURIComponent(automationId)}`)
      .then((config) => {
        nextRuns.set(automationId, {
          value: config?.next_run ?? null,
          lastTriggered,
          rejected: false,
          checkedAt: Date.now(),
        });
      })
      .catch(() => {
        nextRuns.set(automationId, {
          value: null,
          lastTriggered,
          rejected: true,
          checkedAt: Date.now(),
        });
      })
      .finally(() => {
        pending.delete(automationId);
        refreshNextRunText(id, automationId);
      });
  }

  function ensureOptionalSection(kind) {
    const titleKey = kind === 'backup' ? 'system.backupsTitle' : 'system.networkTitle';
    const list = h('ul', { class: 'system-list' });
    const section = h(
      'section',
      { class: `system-section ${kind === 'backup' ? 'system-backups' : 'system-network'}` },
      h('h3', {}, localize(currentHass, titleKey)),
      list,
    );
    root.append(section);
    return { section, list };
  }

  function updateOptionalEntities(entities, kind) {
    let section = kind === 'backup' ? backupSection : networkSection;
    let list = kind === 'backup' ? backupList : networkList;
    if (!entities.length) {
      section?.remove();
      if (kind === 'backup') {
        backupSection = undefined;
        backupList = undefined;
      } else {
        networkSection = undefined;
        networkList = undefined;
      }
      return;
    }
    if (!section) {
      ({ section, list } = ensureOptionalSection(kind));
      if (kind === 'backup') {
        backupSection = section;
        backupList = list;
      } else {
        networkSection = section;
        networkList = list;
      }
    }
    list.replaceChildren(...entities.map(({ id, entity }) => h(
      'li',
      { class: 'system-row' },
      h('span', { class: 'system-name' }, entityName(entity, id)),
      h('span', { class: 'system-times' }, formattedState(currentHass, entity) ?? entity.state),
    )));
  }

  function update(nextHass) {
    currentHass = nextHass;
    heading.textContent = localize(nextHass, 'shell.tabSystem');
    automationSection.querySelector('h3').textContent = localize(nextHass, 'system.automationsTitle');
    updateSection.querySelector('h3').textContent = localize(nextHass, 'system.updatesTitle');

    const states = Object.entries(nextHass?.states ?? {})
      .filter(([id]) => id.split('.')[0] === 'automation')
      .sort(([left], [right]) => left.localeCompare(right));
    const seen = new Set();
    for (const [id, entity] of states) {
      seen.add(id);
      let node = rowNodes.get(id);
      if (!node) {
        node = automationRow(id, entity);
        automationList.append(node.row);
      }
      node.name.textContent = entityName(entity, id);
      node.name.title = entityName(entity, id);
      refreshNextRunText(id, entity.attributes?.id);
      const lastText = formatTime(nextHass, entity.attributes?.last_triggered);
      node.last.textContent = lastText;
      node.last.setAttribute(
        'aria-label',
        localize(nextHass, 'system.timeWithLabel', {
          label: localize(nextHass, 'system.lastTriggered'),
          time: lastText,
        }),
      );
      requestNextRun(id, entity);
    }
    for (const [id, node] of rowNodes) {
      if (!seen.has(id)) {
        node.row.remove();
        rowNodes.delete(id);
      }
    }
    automationEmpty.hidden = states.length > 0;
    automationEmpty.textContent = states.length ? '' : localize(nextHass, 'system.noAutomations');
    automationList.hidden = states.length === 0;

    const updates = Object.entries(nextHass?.states ?? {})
      .filter(([id]) => id.split('.')[0] === 'update')
      .sort(([left], [right]) => left.localeCompare(right));
    updateList.replaceChildren(...updates.map(([id, entity]) => h(
      'li',
      { class: 'system-row' },
      h('span', { class: 'system-name' }, entityName(entity, id)),
      h('span', { class: 'system-times' }, formattedState(nextHass, entity) ?? entity.state),
    )));
    updateSection.hidden = updates.length === 0;

    const backups = Object.entries(nextHass?.states ?? {})
      .filter(([id]) => id.startsWith('sensor.backup_'))
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([id, entity]) => ({ id, entity }));
    updateOptionalEntities(backups, 'backup');

    const network = Object.entries(nextHass?.states ?? {})
      .filter(([, entity]) => entity.attributes?.device_class === 'connectivity')
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([id, entity]) => ({ id, entity }));
    updateOptionalEntities(network, 'network');
  }

  update(hass);
  return { root, update };
}
