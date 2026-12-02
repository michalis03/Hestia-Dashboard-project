import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { Window } from 'happy-dom';

const window = new Window();
globalThis.window = window;
globalThis.document = window.document;
globalThis.DocumentFragment = window.DocumentFragment;

const { element, fragment, svg, template, text, when } = await import('../src/dom.js');

test('builds a nested tree with attributes, properties, text and listeners', () => {
  const clicks = [];
  const button = element('button', {
    attrs: { type: 'button', 'aria-label': 'Toggle Example lamp' },
    props: { disabled: true },
    on: { click: () => clicks.push('clicked') },
    text: 'Example lamp',
  });
  const card = element(
    'div',
    { attrs: { class: 'card', 'data-room': 'sample-room' } },
    element('h2', { text: 'Sample room' }),
    button,
  );

  assert.equal(card.tagName, 'DIV');
  assert.equal(card.getAttribute('class'), 'card');
  assert.equal(card.getAttribute('data-room'), 'sample-room');
  assert.equal(card.querySelector('h2').textContent, 'Sample room');
  assert.equal(button.getAttribute('type'), 'button');
  assert.equal(button.getAttribute('aria-label'), 'Toggle Example lamp');
  assert.equal(button.disabled, true);
  assert.equal(button.textContent, 'Example lamp');
  button.disabled = false;
  button.click();
  assert.deepEqual(clicks, ['clicked']);
});

test('reuses an existing element instead of creating another one', () => {
  const node = element('p', { text: 'Sample room' });
  const same = element(node, { attrs: { class: 'room' } }, text(' added'));
  assert.equal(same, node);
  assert.equal(node.getAttribute('class'), 'room');
  assert.equal(node.textContent, 'Sample room added');
});

test('treats text as text and never parses markup', () => {
  const paragraph = element('p', { text: '<b>Sample room</b>' });
  assert.equal(paragraph.childNodes.length, 1);
  assert.equal(paragraph.firstChild.nodeType, 3);
  assert.equal(paragraph.textContent, '<b>Sample room</b>');
  assert.equal(paragraph.querySelector('b'), null);

  const appended = element('p', {}, text('<i>light.example_lamp</i>'));
  assert.equal(appended.children.length, 0);
  assert.equal(appended.textContent, '<i>light.example_lamp</i>');
});

test('attaches a listener once even when the node is reused', () => {
  let calls = 0;
  const counting = () => {
    calls += 1;
  };
  const node = element('button', { on: { click: counting } });
  element(node, { on: { click: counting } });
  element(node, { on: { click: counting } });
  node.click();
  assert.equal(calls, 1);
  node.click();
  assert.equal(calls, 2);
});

test('keeps children in order and skips empty, null, undefined and false', () => {
  const list = element(
    'ul',
    {},
    'first',
    null,
    undefined,
    false,
    '',
    ['second', ['third']],
    element('li', { text: 'fourth' }),
  );
  assert.deepEqual(
    [...list.childNodes].map((node) => node.textContent),
    ['first', 'second', 'third', 'fourth'],
  );
});

test('builds conditional children lazily', () => {
  let built = 0;
  const hidden = when(false, () => {
    built += 1;
    return element('span', { text: 'never built' });
  });
  assert.equal(hidden, null);
  assert.equal(built, 0);
  assert.equal(when(true, () => 'shown'), 'shown');
  assert.deepEqual(when(true, 'one', 'two'), ['one', 'two']);
});

test('builds a fragment with the expected children', () => {
  const list = fragment('a', element('span', { text: 'b' }), null, ['c']);
  assert.equal(list.nodeType, 11);
  assert.deepEqual([...list.childNodes].map((node) => node.textContent), ['a', 'b', 'c']);
});

test('refuses event handler attributes instead of writing them', () => {
  assert.throws(
    () => element('div', { attrs: { onclick: 'return false' } }),
    /onclick/,
  );
  assert.throws(
    () => element('div', { props: { ONCLICK: () => {} } }),
    /ONCLICK/,
  );
  const node = element('div');
  assert.equal(node.hasAttribute('onclick'), false);
});

test('builds an SVG tree from descriptors and inherits the namespace', () => {
  const plan = template({
    tag: 'svg',
    svg: true,
    attrs: { viewBox: '0 0 100 100', role: 'img' },
    children: [
      { tag: 'rect', attrs: { x: 0, y: 0, width: 100, height: 100 } },
      {
        tag: 'g',
        children: [
          { tag: 'circle', attrs: { cx: 25, cy: 25, r: 3 } },
          'Sample room',
        ],
      },
    ],
  });

  assert.equal(plan.namespaceURI, 'http://www.w3.org/2000/svg');
  assert.equal(plan.getAttribute('viewBox'), '0 0 100 100');
  assert.equal(plan.querySelector('rect').namespaceURI, 'http://www.w3.org/2000/svg');
  assert.equal(plan.querySelector('g circle').getAttribute('r'), '3');
  assert.equal(plan.querySelector('g').textContent, 'Sample room');
});

test('creates an SVG element directly with the expected namespace', () => {
  const circle = svg('circle', { attrs: { cx: 25, cy: 25, r: 3 } }, 'Sample room');
  assert.equal(circle.namespaceURI, 'http://www.w3.org/2000/svg');
  assert.equal(circle.getAttribute('cx'), '25');
  assert.equal(circle.getAttribute('r'), '3');
  assert.equal(circle.textContent, 'Sample room');
});

test('builds an HTML template tree with conditional children', () => {
  const card = template({
    tag: 'section',
    attrs: { class: 'card' },
    children: [
      { tag: 'h3', text: 'Sample room' },
      when(false, () => ({ tag: 'p', text: 'hidden' })),
      when(true, () => ({ tag: 'p', text: 'shown' })),
    ],
  });
  assert.equal(card.tagName, 'SECTION');
  assert.equal(card.querySelector('h3').textContent, 'Sample room');
  assert.equal(card.querySelectorAll('p').length, 1);
  assert.equal(card.querySelector('p').textContent, 'shown');
});

function sourceFiles(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const url = new URL(`${entry.name}${entry.isDirectory() ? '/' : ''}`, directory);
    if (entry.isDirectory()) files.push(...sourceFiles(url));
    else files.push(url);
  }
  return files;
}

test('no source file assigns dynamic markup', () => {
  // Empty by default: the rule has no exceptions in src/.
  const allowlist = new Set();
  const offenders = [];
  for (const file of sourceFiles(new URL('../src/', import.meta.url))) {
    if (allowlist.has(file.pathname)) continue;
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, index) => {
      const withoutLiteralAssignment = line.replace(
        /\.innerHTML\s*=\s*(['"])(?:(?!\1).)*\1/g,
        '',
      );
      if (/\binnerHTML\b/.test(withoutLiteralAssignment)) {
        offenders.push(`${file.pathname.split('/src/')[1]}:${index + 1}`);
      }
    });
  }
  assert.deepEqual(offenders, []);
});
