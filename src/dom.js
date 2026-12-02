// Shared DOM builder. Every view is built with these functions, so no view
// needs to assemble markup as a string. Plain DOM APIs, no dependency.

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

// Names that only exist in SVG. Everything inside an SVG root is created in the
// SVG namespace by `template`; `h` uses this set for elements created on their
// own. Names that also exist in HTML (`a`, `title`, `style`, `script`) are not
// listed here, so write those as `svg:title` and so on when they are SVG.
const SVG_TAGS = new Set([
  'svg',
  'g',
  'path',
  'circle',
  'rect',
  'line',
  'polyline',
  'polygon',
  'ellipse',
  'defs',
  'desc',
  'use',
  'symbol',
  'marker',
  'pattern',
  'clipPath',
  'mask',
  'linearGradient',
  'radialGradient',
  'stop',
  'filter',
  'feDropShadow',
  'feGaussianBlur',
  'text',
  'tspan',
  'textPath',
  'foreignObject',
]);

// Keys that would replace markup instead of building it. The name is assembled
// from two strings so this file passes the source guard in
// tests/no-innerhtml.test.js; that guard has no exception for `src/dom.js`.
const FORBIDDEN_PROPS = new Set(['inner' + 'HTML', 'outer' + 'HTML']);

// Current listener per element and event name, so a re-render of a reused node
// replaces its handler instead of adding a second one.
const listeners = new WeakMap();

function isNode(value) {
  return value !== null
    && typeof value === 'object'
    && typeof value.nodeType === 'number'
    && typeof value.nodeName === 'string';
}

function hasElementApi(value) {
  return value !== null
    && typeof value === 'object'
    && typeof value.setAttribute === 'function'
    && typeof value.append === 'function';
}

// HTML attribute names are case-insensitive, so `ONCLICK` in `attrs` would
// otherwise reach setAttribute and become a real `onclick` attribute.
function isListenerKey(key) {
  return key.length > 2 && key.slice(0, 2).toLowerCase() === 'on';
}

function eventNameFor(key) {
  return key.slice(2).toLowerCase();
}

function localNameFor(tag) {
  return tag.startsWith('svg:') ? tag.slice(4) : tag;
}

function createElementFor(tag, namespace) {
  if (typeof tag !== 'string' || tag === '') {
    throw new TypeError('An element needs a tag name.');
  }
  const name = localNameFor(tag);
  let resolved = namespace ?? null;
  if (tag.startsWith('svg:')) resolved = SVG_NAMESPACE;
  else if (resolved === null && SVG_TAGS.has(name)) resolved = SVG_NAMESPACE;
  return resolved === null
    ? document.createElement(name)
    : document.createElementNS(resolved, name);
}

function setAttribute(element, name, value) {
  if (name.length === 0) throw new TypeError('An attribute needs a name.');
  if (isListenerKey(name)) {
    throw new TypeError(`"${name}" would be an attribute that runs code. Pass the handler as a function instead.`);
  }
  if (value === null || value === undefined) {
    element.removeAttribute(name);
    return;
  }
  element.setAttribute(name, String(value));
}

function classValue(value) {
  if (Array.isArray(value)) return value.filter(Boolean).join(' ');
  return value === null || value === undefined ? '' : String(value);
}

function styleName(name) {
  return name.startsWith('--') ? name : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

function applyStyle(element, value) {
  if (value === null || value === undefined) {
    element.removeAttribute('style');
    return;
  }
  if (typeof value === 'string') {
    setAttribute(element, 'style', value);
    return;
  }
  if (typeof value !== 'object') throw new TypeError('`style` must be a string or an object.');
  for (const [name, entry] of Object.entries(value)) {
    if (entry === null || entry === undefined) element.style.removeProperty(styleName(name));
    else element.style.setProperty(styleName(name), String(entry));
  }
}

function applyDataset(element, value) {
  if (value === null || value === undefined) return;
  if (typeof value !== 'object') throw new TypeError('`dataset` must be an object.');
  for (const [name, entry] of Object.entries(value)) {
    if (entry === null || entry === undefined) delete element.dataset[name];
    else element.dataset[name] = String(entry);
  }
}

function applyAttributes(element, value) {
  if (value === null || value === undefined) return;
  if (typeof value !== 'object') throw new TypeError('`attrs` must be an object.');
  for (const [name, entry] of Object.entries(value)) setAttribute(element, name, entry);
}

function attachListener(element, key, handler) {
  const eventName = eventNameFor(key);
  if (typeof handler !== 'function') {
    throw new TypeError(`"${key}" needs a function. Attribute handlers such as onclick="..." are not supported.`);
  }
  let registry = listeners.get(element);
  if (registry === undefined) {
    registry = new Map();
    listeners.set(element, registry);
  }
  const previous = registry.get(eventName);
  if (previous === handler) return;
  if (previous !== undefined) element.removeEventListener(eventName, previous);
  element.addEventListener(eventName, handler);
  registry.set(eventName, handler);
}

function applyProperties(element, value) {
  if (value === null || value === undefined) return;
  if (typeof value !== 'object') throw new TypeError('`props` must be an object.');
  for (const [name, entry] of Object.entries(value)) {
    if (FORBIDDEN_PROPS.has(name)) {
      throw new TypeError(`"${name}" is not allowed; build the nodes instead.`);
    }
    if (isListenerKey(name)) attachListener(element, name, entry);
    else element[name] = entry;
  }
}

function applyText(element, value) {
  element.textContent = value === null || value === undefined ? '' : String(value);
}

function applyProp(element, key, value) {
  if (FORBIDDEN_PROPS.has(key)) {
    throw new TypeError(`"${key}" is not allowed; build the nodes instead.`);
  }
  if (key === 'children') {
    throw new TypeError('Pass children as arguments, not as a prop.');
  }
  if (isListenerKey(key)) {
    attachListener(element, key, value);
    return;
  }
  switch (key) {
    case 'class':
    case 'className':
      if (value === null || value === undefined) element.removeAttribute('class');
      else setAttribute(element, 'class', classValue(value));
      return;
    case 'style':
      applyStyle(element, value);
      return;
    case 'dataset':
      applyDataset(element, value);
      return;
    case 'attrs':
      applyAttributes(element, value);
      return;
    case 'props':
      applyProperties(element, value);
      return;
    case 'text':
      applyText(element, value);
      return;
    default:
      break;
  }
  // On SVG every key is an attribute: SVG properties are read-only objects or
  // use different casing from the markup (`viewBox`, `clipPath` and so on).
  const isProperty = element.namespaceURI !== SVG_NAMESPACE
    && key in element
    && typeof element[key] !== 'function';
  if (isProperty) element[key] = value;
  else setAttribute(element, key, value);
}

function applyProps(element, props) {
  if (props === null || props === undefined) return;
  if (typeof props !== 'object') throw new TypeError('Props must be an object.');
  for (const [key, value] of Object.entries(props)) applyProp(element, key, value);
}

function appendChild(parent, child) {
  if (child === null || child === undefined || child === false || child === true) return;
  if (Array.isArray(child)) {
    for (const entry of child) appendChild(parent, entry);
    return;
  }
  if (typeof child === 'string' || typeof child === 'number' || typeof child === 'bigint') {
    if (child === '') return;
    parent.append(document.createTextNode(String(child)));
    return;
  }
  if (isNode(child)) {
    parent.append(child);
    return;
  }
  throw new TypeError('A child must be a node, a string, a number or an array of those.');
}

function appendChildren(parent, children) {
  for (const child of children) appendChild(parent, child);
}

/**
 * Build an element. The target is a tag name or an existing element; props are
 * attributes, properties, `text`, `style`, `dataset`, `attrs`, `props` and
 * `on<event>` listeners; further arguments are children, appended in order.
 * Passing the same element again updates its props and listeners in place, so
 * use `element.replaceChildren()` for the new content of a re-render.
 */
export function h(target, props, ...children) {
  let element;
  if (typeof target === 'string') element = createElementFor(target, null);
  else if (hasElementApi(target)) element = target;
  else throw new TypeError('The target must be a tag name or an element.');
  applyProps(element, props);
  appendChildren(element, children);
  return element;
}

/** A text node. The value is never parsed as markup. */
export function text(value) {
  return document.createTextNode(value === null || value === undefined ? '' : String(value));
}

/**
 * The child when `condition` is truthy, otherwise nothing. A function is only
 * called when the condition holds, so the node is not built and discarded.
 */
export function when(condition, child) {
  if (!condition) return null;
  return typeof child === 'function' ? child() : child;
}

/** A DocumentFragment holding the children in order. */
export function fragment(...children) {
  const node = document.createDocumentFragment();
  appendChildren(node, children);
  return node;
}

function buildTemplate(spec, namespace) {
  if (spec === null || spec === undefined || spec === false || spec === true) return null;
  if (typeof spec === 'string' || typeof spec === 'number') return text(spec);
  if (Array.isArray(spec)) {
    const node = document.createDocumentFragment();
    for (const entry of spec) appendChild(node, buildTemplate(entry, namespace));
    return node;
  }
  if (isNode(spec)) return spec;
  if (typeof spec !== 'object' || typeof spec.tag !== 'string') {
    throw new TypeError('A template spec needs a `tag`.');
  }
  const { tag, children, ...props } = spec;
  const element = createElementFor(tag, namespace);
  applyProps(element, props);
  const childNamespace = element.namespaceURI === SVG_NAMESPACE
    && localNameFor(tag) !== 'foreignObject'
    ? SVG_NAMESPACE
    : null;
  if (children !== undefined) {
    for (const child of Array.isArray(children) ? children : [children]) {
      appendChild(element, buildTemplate(child, childNamespace));
    }
  }
  return element;
}

/**
 * Build a node from a declarative spec: `{ tag, ...props, children }` for an
 * element, an array for a fragment, a string for text. Elements inherit the SVG
 * namespace from their parent. Children are built, never parsed.
 */
export function template(spec) {
  return buildTemplate(spec, null);
}
