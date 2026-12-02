import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Window } from 'happy-dom';

const window = new Window();
globalThis.window = window;
globalThis.document = window.document;
globalThis.Element = window.Element;

const { fragment, h, template, text, when } = await import('../src/dom.js');

const SVG = 'http://www.w3.org/2000/svg';

test('builds a nested tree with attributes, properties and text', () => {
  const card = h(
    'div',
    { class: ['card', 'sample'], id: 'sample-card' },
    h('h2', { text: 'Sample room' }),
    h('button', {
      type: 'button',
      disabled: true,
      attrs: { 'aria-label': 'Example lamp' },
      props: { value: 'example-value' },
      text: 'Example lamp',
    }),
  );

  assert.equal(card.parentNode, null);
  assert.equal(card.localName, 'div');
  assert.equal(card.getAttribute('class'), 'card sample');
  assert.equal(card.id, 'sample-card');

  const heading = card.firstElementChild;
  assert.equal(heading.localName, 'h2');
  assert.equal(heading.childNodes.length, 1);
  assert.equal(heading.firstChild.nodeType, 3);
  assert.equal(heading.textContent, 'Sample room');

  const button = card.lastElementChild;
  assert.equal(button.localName, 'button');
  assert.equal(button.getAttribute('type'), 'button');
  assert.equal(button.disabled, true);
  assert.equal(button.hasAttribute('disabled'), true);
  assert.equal(button.getAttribute('aria-label'), 'Example lamp');
  assert.equal(button.textContent, 'Example lamp');

  const input = h('input', { type: 'text', props: { value: 'example-value' } });
  assert.equal(input.value, 'example-value');
  assert.equal(input.hasAttribute('value'), false);
});

test('sets text as text and never parses markup', () => {
  const holder = h('div', { text: '<b>Example</b>' });
  assert.equal(holder.childNodes.length, 1);
  assert.equal(holder.firstChild.nodeType, 3);
  assert.equal(holder.textContent, '<b>Example</b>');
  assert.equal(holder.children.length, 0);

  const standalone = text('<img src=x onerror=alert(1)>');
  assert.equal(standalone.nodeType, 3);
  assert.equal(standalone.textContent, '<img src=x onerror=alert(1)>');

  const asChild = h('div', {}, '<i>Example</i>');
  assert.equal(asChild.children.length, 0);
  assert.equal(asChild.textContent, '<i>Example</i>');
});

test('attaches a listener once and keeps it across a re-render', () => {
  let clicks = 0;
  const onClick = () => {
    clicks += 1;
  };
  const button = h('button', { onclick: onClick }, 'Example');

  h(button, { onclick: onClick }, 'Again');
  button.click();
  assert.equal(clicks, 1);
  assert.equal(button.getAttribute('onclick'), null);

  let replacements = 0;
  h(button, { onclick: () => {
    replacements += 1;
  } });
  button.click();
  assert.equal(clicks, 1);
  assert.equal(replacements, 1);
});

test('renders children in order and skips empty, null, undefined and false', () => {
  const list = h(
    'ul',
    {},
    h('li', { text: 'One' }),
    null,
    undefined,
    false,
    '',
    [h('li', { text: 'Two' }), [h('li', { text: 'Three' })]],
    when(false, () => h('li', { text: 'Never' })),
    0,
  );

  assert.deepEqual([...list.children].map((item) => item.textContent), ['One', 'Two', 'Three']);
  assert.equal(list.textContent, 'OneTwoThree0');
  assert.equal(when(undefined, () => h('li')), null);
  assert.equal(when('yes', () => h('li', { text: 'Built' })).textContent, 'Built');
});

test('builds a fragment with the expected children', () => {
  const node = fragment(h('span', { text: 'A' }), null, ['B', false]);

  assert.equal(node.nodeType, 11);
  assert.equal(node.childNodes.length, 2);
  assert.equal(node.textContent, 'AB');

  const parent = h('div', {}, node);
  assert.equal(parent.childNodes.length, 2);
  assert.equal(parent.textContent, 'AB');
});

test('refuses event handler attributes in any case and converts them to listeners', () => {
  assert.throws(() => h('button', { attrs: { onclick: 'alert(1)' } }), TypeError);
  assert.throws(() => h('button', { onclick: 'alert(1)' }), TypeError);
  assert.throws(() => h('button', { 'on mouseover': 'alert(1)' }), TypeError);
  // HTML lowercases attribute names, so mixed-case keys must be caught too.
  assert.throws(() => h('button', { attrs: { ONCLICK: 'alert(1)' } }), TypeError);
  assert.throws(() => h('button', { attrs: { OnClick: 'alert(1)' } }), TypeError);
  assert.throws(() => h('button', { ONCLICK: 'alert(1)' }), TypeError);
  assert.throws(() => h('button', { props: { OnClick: 'alert(1)' } }), TypeError);

  let clicks = 0;
  const button = h('button', { onclick: () => {
    clicks += 1;
  } });
  assert.equal(button.getAttribute('onclick'), null);
  button.click();
  assert.equal(clicks, 1);

  let mixedClicks = 0;
  const mixed = h('button', { OnClick: () => {
    mixedClicks += 1;
  } });
  assert.equal(mixed.getAttribute('OnClick'), null);
  assert.equal(mixed.getAttribute('onclick'), null);
  mixed.click();
  assert.equal(mixedClicks, 1);

  let propClicks = 0;
  const viaProps = h('button', { props: { ONCLICK: () => {
    propClicks += 1;
  } } });
  assert.equal(viaProps.getAttribute('ONCLICK'), null);
  viaProps.click();
  assert.equal(propClicks, 1);
});

test('creates SVG elements in the SVG namespace', () => {
  const plan = h(
    'svg',
    { viewBox: '0 0 100 100', attrs: { xmlns: SVG } },
    h('g', { class: 'rooms' }, h('path', { d: 'M0 0L10 10Z', fill: 'none' })),
    h('svg:title', { text: 'Sample plan' }),
  );

  assert.equal(plan.namespaceURI, SVG);
  assert.equal(plan.getAttribute('viewBox'), '0 0 100 100');
  assert.equal(plan.getAttribute('viewbox'), null);

  const group = plan.firstElementChild;
  assert.equal(group.namespaceURI, SVG);
  assert.equal(group.getAttribute('class'), 'rooms');

  const path = group.firstElementChild;
  assert.equal(path.namespaceURI, SVG);
  assert.equal(path.localName, 'path');
  assert.equal(path.getAttribute('d'), 'M0 0L10 10Z');
  assert.equal(path.getAttribute('fill'), 'none');

  const title = plan.lastElementChild;
  assert.equal(title.namespaceURI, SVG);
  assert.equal(title.textContent, 'Sample plan');
});

test('builds a template tree from a spec without parsing markup', () => {
  const plan = template({
    tag: 'svg',
    viewBox: '0 0 40 20',
    attrs: { role: 'img' },
    children: [
      {
        tag: 'g',
        class: ['plan', 'sample'],
        children: [
          { tag: 'polygon', points: '0,0 40,0 40,20', fill: 'currentColor' },
          { tag: 'title', text: 'Sample room' },
          { tag: 'text', x: 4, y: 12, text: '<Sample room>' },
        ],
      },
      null,
    ],
  });

  assert.equal(plan.namespaceURI, SVG);
  assert.equal(plan.getAttribute('viewBox'), '0 0 40 20');
  assert.equal(plan.getAttribute('role'), 'img');
  assert.equal(plan.children.length, 1);

  const group = plan.firstElementChild;
  assert.equal(group.namespaceURI, SVG);
  assert.equal(group.getAttribute('class'), 'plan sample');
  assert.equal(group.children.length, 3);

  const polygon = group.children[0];
  assert.equal(polygon.namespaceURI, SVG);
  assert.equal(polygon.getAttribute('points'), '0,0 40,0 40,20');

  const title = group.children[1];
  assert.equal(title.namespaceURI, SVG);
  assert.equal(title.localName, 'title');
  assert.equal(title.textContent, 'Sample room');

  const label = group.children[2];
  assert.equal(label.namespaceURI, SVG);
  assert.equal(label.textContent, '<Sample room>');
  assert.equal(label.children.length, 0);
  assert.equal(label.getAttribute('x'), '4');

  const list = template([{ tag: 'span', text: 'A' }, 'B', false]);
  assert.equal(list.nodeType, 11);
  assert.equal(list.textContent, 'AB');
});
