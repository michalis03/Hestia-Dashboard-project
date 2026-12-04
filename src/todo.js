// The Home tab shopping list, backed by any todo entity the user configures.
// It subscribes while mounted and calls the todo websocket commands.
import { h } from './dom.js';
import { localize } from './localize.js';

const todoStyles = `
  .home-todo { display: grid; gap: 8px; padding: 16px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: var(--hestia-radius, var(--ha-card-border-radius, 12px)); background: var(--hestia-surface, transparent); }
  .home-todo[hidden] { display: none; }
  .home-todo h2 { margin: 0; }
  .home-todo-items { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
  .home-todo-item { display: flex; align-items: center; gap: 8px; }
  .home-todo-item input:checked + span { text-decoration: line-through; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
  .home-todo-empty { margin: 0; color: var(--hestia-muted, var(--secondary-text-color, #555)); }
  .home-todo-add { display: flex; gap: 8px; }
  .home-todo-add input { flex: 1 1 auto; min-width: 0; padding: 6px 8px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 8px; background: var(--hestia-background, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); font: inherit; }
  .home-todo-add button { padding: 6px 12px; border: 1px solid var(--hestia-border, var(--divider-color, #ddd)); border-radius: 8px; background: var(--hestia-surface, var(--card-background-color, #fff)); color: var(--hestia-text, var(--primary-text-color, #212121)); cursor: pointer; }
  .home-todo-add button:focus-visible, .home-todo-item input:focus-visible { outline: 2px solid var(--hestia-accent, var(--primary-color, #03a9f4)); outline-offset: 2px; }
`;

/**
 * Build the optional shopping list. `shoppingList` names a todo entity; with no
 * entity the section stays hidden and no websocket call is made.
 */
export function createTodoList({ hass, hestia = {} }) {
  const entityId = typeof hestia.shoppingList === 'string' ? hestia.shoppingList : '';
  let currentHass = hass;
  let unsubscribe;
  let destroyed = false;
  let subscribed = false;
  // Bumped on every teardown so a subscription that resolves late cannot
  // attach to a list that has already been disconnected.
  let generation = 0;

  const title = h('h2', {}, localize(currentHass, 'home.shoppingTitle'));
  const list = h('ul', { class: 'home-todo-items' });
  const empty = h('p', { class: 'home-todo-empty' });
  const input = h('input', {
    type: 'text',
    'aria-label': localize(currentHass, 'home.shoppingAddLabel'),
  });
  const add = h('button', {
    type: 'button',
    onclick: () => addItem(),
  }, localize(currentHass, 'home.shoppingAdd'));
  const root = h(
    'section',
    { class: 'home-todo', hidden: !entityId },
    h('style', { text: todoStyles }),
    title,
    list,
    empty,
    h('div', { class: 'home-todo-add' }, input, add),
  );

  function renderItems(items) {
    list.replaceChildren();
    const entries = Array.isArray(items) ? items : [];
    empty.hidden = entries.length > 0;
    empty.textContent = entries.length ? '' : localize(currentHass, 'home.shoppingEmpty');
    for (const item of entries) {
      if (!item || typeof item.summary !== 'string') continue;
      const checkbox = h('input', {
        type: 'checkbox',
        checked: item.status === 'completed',
        onchange: () => updateItem(item.uid, checkbox.checked),
      });
      list.append(h('li', {}, h('label', { class: 'home-todo-item' }, checkbox, h('span', {}, item.summary))));
    }
  }

  function addItem() {
    const text = input.value.trim();
    if (!text || !entityId) return;
    input.value = '';
    currentHass?.callWS?.({ type: 'todo/item/add', entity_id: entityId, item: text })?.catch?.(() => {});
  }

  function updateItem(uid, completed) {
    if (!entityId || !uid) return;
    currentHass?.callWS?.({
      type: 'todo/item/update',
      entity_id: entityId,
      item: uid,
      status: completed ? 'completed' : 'needs_action',
    })?.catch?.(() => {});
  }

  function applyResponse(response) {
    if (!response || destroyed) return;
    if (Array.isArray(response)) renderItems(response);
    else renderItems(response.items ?? []);
  }

  function subscribe() {
    if (!entityId || destroyed || subscribed) return;
    const canSubscribe = typeof currentHass?.connection?.subscribeMessage === 'function';
    const canCall = typeof currentHass?.callWS === 'function';
    if (!canSubscribe && !canCall) return;
    subscribed = true;
    const current = ++generation;
    const retry = () => {
      if (current === generation) subscribed = false;
    };
    if (canSubscribe) {
      currentHass.connection.subscribeMessage((event) => {
        if (event?.entity_id && event.entity_id !== entityId) return;
        applyResponse(event);
      }, { type: 'todo/item/subscribe', entity_id: entityId })
        .then((stop) => {
          if (destroyed || current !== generation || !subscribed) stop?.();
          else unsubscribe = stop;
        })
        .catch(retry);
    } else {
      currentHass?.callWS?.({ type: 'todo/item/subscribe', entity_id: entityId })
        ?.then?.(applyResponse)
        ?.catch?.(retry);
    }
    currentHass?.callWS?.({ type: 'todo/item/list', entity_id: entityId })
      ?.then?.(applyResponse)
      ?.catch?.(() => {});
  }

  function update(nextHass) {
    currentHass = nextHass;
    title.textContent = localize(nextHass, 'home.shoppingTitle');
    input.setAttribute('aria-label', localize(nextHass, 'home.shoppingAddLabel'));
    add.textContent = localize(nextHass, 'home.shoppingAdd');
    if (!list.children.length) empty.textContent = localize(nextHass, 'home.shoppingEmpty');
    if (!subscribed) subscribe();
  }

  function unsubscribeNow() {
    generation += 1;
    if (typeof unsubscribe === 'function') unsubscribe();
    unsubscribe = undefined;
    subscribed = false;
  }

  // Home Assistant detaches and re-attaches the same card element when the
  // user changes dashboards or views, so a disconnect is temporary and a
  // later connect subscribes again. `destroy` is only for a replaced render.
  function disconnect() {
    unsubscribeNow();
  }

  function connect() {
    if (destroyed) return;
    subscribe();
  }

  function destroy() {
    destroyed = true;
    unsubscribeNow();
  }

  subscribe();
  update(hass);
  return { root, update, connect, disconnect, destroy };
}
