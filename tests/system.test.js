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

const uiAutomation = {
  entity_id: 'automation.example_morning',
  state: 'on',
  attributes: {
    friendly_name: 'Example morning',
    id: 'abc123',
    last_triggered: '2026-12-08T06:30:00Z',
  },
};
const yamlAutomation = {
  entity_id: 'automation.example_yaml',
  state: 'off',
  attributes: { friendly_name: 'Example yaml' },
};
const updateEntity = {
  entity_id: 'update.example_core',
  state: 'on',
  attributes: { friendly_name: 'Core update' },
};
const backupSensor = {
  entity_id: 'sensor.backup_last_successful_automatic_backup',
  state: '2026-12-08T03:00:00Z',
  attributes: { friendly_name: 'Example backup' },
};
const networkSensor = {
  entity_id: 'binary_sensor.example_router',
  state: 'on',
  attributes: { friendly_name: 'Example router', device_class: 'connectivity' },
};

function hass(states, extra = {}) {
  return {
    states,
    locale: { language: 'en' },
    formatEntityState: (entity) => entity.state,
    ...extra,
  };
}

function makeShell(states, extra = {}) {
  return createShell({ hass: hass(states, extra), hestia: { version: 3 }, view: 'system' });
}

function flush() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function rows(shell, selector) {
  return [...shell.root.querySelectorAll(`${selector} .system-row`)];
}

function after(ms, action) {
  const realNow = Date.now;
  Date.now = () => realNow() + ms;
  try {
    action();
  } finally {
    Date.now = realNow;
  }
}

function format(value, locale = 'en') {
  return new Date(value).toLocaleString(locale, {
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

test('shows the next-run and last-triggered times for a configured automation', async () => {
  const calls = [];
  const shell = makeShell({ [uiAutomation.entity_id]: uiAutomation }, {
    callApi: (method, path) => {
      calls.push([method, path]);
      return Promise.resolve({ next_run: '2099-01-01T06:30:00Z' });
    },
  });
  await flush();
  const [row] = rows(shell, '.system-automations');
  assert.equal(row.querySelector('.system-name').textContent, 'Example morning');
  assert.equal(row.querySelector('.system-next').textContent, format('2099-01-01T06:30:00Z'));
  assert.equal(row.querySelector('.system-last').textContent, format(uiAutomation.attributes.last_triggered));
  assert.deepEqual(calls, [['GET', 'config/automation/config/abc123']]);
  assert.equal(
    row.querySelector('.system-next').getAttribute('aria-label'),
    `Next run: ${format('2099-01-01T06:30:00Z')}`,
  );
  assert.equal(
    row.querySelector('.system-last').getAttribute('aria-label'),
    `Last triggered: ${format(uiAutomation.attributes.last_triggered)}`,
  );
});

test('a YAML-only automation shows dashes and does not request a config', async () => {
  const calls = [];
  const shell = makeShell({ [yamlAutomation.entity_id]: yamlAutomation }, {
    callApi: (...args) => {
      calls.push(args);
      return Promise.resolve({});
    },
  });
  await flush();
  const [row] = rows(shell, '.system-automations');
  assert.equal(row.querySelector('.system-name').textContent, 'Example yaml');
  assert.equal(row.querySelector('.system-next').textContent, '—');
  assert.equal(row.querySelector('.system-last').textContent, '—');
  assert.equal(calls.length, 0);
});

test('an unreadable or rejected config leaves the row renderable', async () => {
  const empty = makeShell({ [uiAutomation.entity_id]: uiAutomation }, {
    callApi: () => Promise.resolve(null),
  });
  await flush();
  const [emptyRow] = rows(empty, '.system-automations');
  assert.equal(emptyRow.querySelector('.system-next').textContent, '—');
  assert.equal(emptyRow.querySelector('.system-last').textContent, format(uiAutomation.attributes.last_triggered));

  const rejected = makeShell({ [uiAutomation.entity_id]: uiAutomation }, {
    callApi: () => Promise.reject(new Error('config unavailable')),
  });
  await flush();
  const [rejectedRow] = rows(rejected, '.system-automations');
  assert.equal(rejectedRow.querySelector('.system-next').textContent, '—');
  assert.equal(rejectedRow.querySelector('.system-last').textContent, format(uiAutomation.attributes.last_triggered));
});

test('does not re-request an automation config while it stays unchanged', async () => {
  const calls = [];
  const shell = makeShell({ [uiAutomation.entity_id]: uiAutomation }, {
    callApi: (...args) => {
      calls.push(args);
      return Promise.resolve({ next_run: '2099-01-01T06:30:00Z' });
    },
  });
  await flush();
  shell.update(hass({ [uiAutomation.entity_id]: uiAutomation }, { callApi: () => Promise.resolve({ next_run: '2099-01-01T06:30:00Z' }) }));
  await flush();
  assert.equal(calls.length, 1);
});

test('refreshes the next-run time when the automation triggers', async () => {
  const calls = [];
  const shell = makeShell({ [uiAutomation.entity_id]: uiAutomation }, {
    callApi: (...args) => {
      calls.push(args);
      return Promise.resolve({
        next_run: calls.length === 1 ? '2099-01-01T06:30:00Z' : '2099-01-02T06:30:00Z',
      });
    },
  });
  await flush();
  const triggered = {
    ...uiAutomation,
    attributes: { ...uiAutomation.attributes, last_triggered: '2026-12-09T07:00:00Z' },
  };
  shell.update(hass({ [uiAutomation.entity_id]: triggered }, {
    callApi: (...args) => {
      calls.push(args);
      return Promise.resolve({ next_run: '2099-01-02T06:30:00Z' });
    },
  }));
  await flush();
  assert.equal(calls.length, 2);
  assert.equal(
    shell.root.querySelector('.system-next').textContent,
    format('2099-01-02T06:30:00Z'),
  );
});

test('refreshes a cached next run once it has passed', async () => {
  const calls = [];
  const shell = makeShell({ [uiAutomation.entity_id]: uiAutomation }, {
    callApi: (...args) => {
      calls.push(args);
      return Promise.resolve({
        next_run: calls.length === 1 ? '2000-01-01T00:00:00Z' : '2099-01-03T06:30:00Z',
      });
    },
  });
  await flush();
  after(61_000, () => shell.update(hass({ [uiAutomation.entity_id]: uiAutomation }, {
    callApi: (...args) => {
      calls.push(args);
      return Promise.resolve({ next_run: '2099-01-03T06:30:00Z' });
    },
  })));
  await flush();
  assert.equal(calls.length, 2);
  assert.equal(
    shell.root.querySelector('.system-next').textContent,
    format('2099-01-03T06:30:00Z'),
  );
});

test('retries the automation config after a rejection', async () => {
  const calls = [];
  const shell = makeShell({ [uiAutomation.entity_id]: uiAutomation }, {
    callApi: (...args) => {
      calls.push(args);
      return calls.length === 1
        ? Promise.reject(new Error('config unavailable'))
        : Promise.resolve({ next_run: '2099-01-04T06:30:00Z' });
    },
  });
  await flush();
  after(61_000, () => shell.update(hass({ [uiAutomation.entity_id]: uiAutomation }, {
    callApi: (...args) => {
      calls.push(args);
      return Promise.resolve({ next_run: '2099-01-04T06:30:00Z' });
    },
  })));
  await flush();
  assert.equal(calls.length, 2);
  assert.equal(
    shell.root.querySelector('.system-next').textContent,
    format('2099-01-04T06:30:00Z'),
  );
});

test('does not repeat a rejected read on immediate updates', async () => {
  const calls = [];
  const shell = makeShell({ [uiAutomation.entity_id]: uiAutomation }, {
    callApi: (...args) => {
      calls.push(args);
      return Promise.reject(new Error('config unavailable'));
    },
  });
  await flush();
  shell.update(hass({ [uiAutomation.entity_id]: uiAutomation }, {
    callApi: (...args) => {
      calls.push(args);
      return Promise.reject(new Error('config unavailable'));
    },
  }));
  shell.update(hass({ [uiAutomation.entity_id]: uiAutomation }, {
    callApi: (...args) => {
      calls.push(args);
      return Promise.reject(new Error('config unavailable'));
    },
  }));
  await flush();
  assert.equal(calls.length, 1);
});

test('reads a seconds-based next run as seconds, not milliseconds', async () => {
  const calls = [];
  const shell = makeShell({ [uiAutomation.entity_id]: uiAutomation }, {
    callApi: (...args) => {
      calls.push(args);
      return Promise.resolve({ next_run: 4102444800 });
    },
  });
  await flush();
  after(61_000, () => shell.update(hass({ [uiAutomation.entity_id]: uiAutomation }, {
    callApi: (...args) => {
      calls.push(args);
      return Promise.resolve({ next_run: 4102444800 });
    },
  })));
  await flush();
  assert.equal(calls.length, 1);
});

test('does not request automation configs for a non-admin user', async () => {
  const calls = [];
  const shell = makeShell({ [uiAutomation.entity_id]: uiAutomation }, {
    user: { name: 'Sample user', is_admin: false },
    callApi: (...args) => {
      calls.push(args);
      return Promise.resolve({ next_run: '2099-01-05T06:30:00Z' });
    },
  });
  await flush();
  assert.equal(calls.length, 0);
  assert.equal(shell.root.querySelector('.system-next').textContent, '—');
});

test('update entities render whenever they exist', () => {
  const shell = makeShell({ [updateEntity.entity_id]: updateEntity });
  const [row] = rows(shell, '.system-updates');
  assert.equal(row.querySelector('.system-name').textContent, 'Core update');
  assert.equal(row.querySelector('.system-times').textContent, 'on');
});

test('backup and network sections appear only when their entities exist', () => {
  const bare = makeShell({ [uiAutomation.entity_id]: uiAutomation });
  assert.equal(bare.root.querySelector('.system-backups'), null);
  assert.equal(bare.root.querySelector('.system-network'), null);

  const full = makeShell({
    [uiAutomation.entity_id]: uiAutomation,
    [backupSensor.entity_id]: backupSensor,
    [networkSensor.entity_id]: networkSensor,
  });
  assert.ok(full.root.querySelector('.system-backups'));
  assert.ok(full.root.querySelector('.system-network'));
  assert.equal(rows(full, '.system-backups')[0].querySelector('.system-name').textContent, 'Example backup');
  assert.equal(rows(full, '.system-network')[0].querySelector('.system-name').textContent, 'Example router');

  full.update(hass({ [uiAutomation.entity_id]: uiAutomation }));
  assert.equal(full.root.querySelector('.system-backups'), null);
  assert.equal(full.root.querySelector('.system-network'), null);
});

test('a home with no automations shows the empty message instead of a list', () => {
  const shell = makeShell({});
  document.body.append(shell.root);
  const section = shell.root.querySelector('.system-automations');
  assert.equal(rows(shell, '.system-automations').length, 0);
  assert.equal(section.querySelector('.system-list').hidden, true);
  assert.equal(section.querySelector('.system-empty').textContent, 'No automations were found.');
  const updates = shell.root.querySelector('.system-updates');
  assert.equal(updates.hidden, true);
  assert.equal(window.getComputedStyle(section.querySelector('.system-list')).display, 'none');
  assert.equal(window.getComputedStyle(updates).display, 'none');
});

test('renders no explanation text in an automation row', () => {
  const shell = makeShell({ [uiAutomation.entity_id]: uiAutomation }, { callApi: () => Promise.resolve({}) });
  const [row] = rows(shell, '.system-automations');
  const text = row.textContent;
  for (const word of ['because', 'skipped', 'would', 'did not', 'reason']) {
    assert.equal(text.includes(word), false, word);
  }
  assert.equal(row.querySelectorAll('.system-name').length, 1);
  assert.equal(row.querySelectorAll('.system-times').length, 1);
});

test('localizes the System tab into Greek', async () => {
  const shell = makeShell({ [uiAutomation.entity_id]: uiAutomation }, {
    locale: { language: 'el' },
    callApi: () => Promise.resolve({ next_run: '2099-01-01T06:30:00Z' }),
  });
  await flush();
  const panel = shell.root.querySelector('#hestia-panel-system .system-tab');
  assert.equal(panel.querySelector('h2').textContent, 'Σύστημα');
  assert.equal(panel.querySelector('.system-automations h3').textContent, 'Αυτοματισμοί');
  assert.equal(panel.querySelector('.system-updates h3').textContent, 'Ενημερώσεις');
  assert.equal(
    panel.querySelector('.system-next').getAttribute('aria-label'),
    `Επόμενη εκτέλεση: ${format('2099-01-01T06:30:00Z', 'el')}`,
  );
});
