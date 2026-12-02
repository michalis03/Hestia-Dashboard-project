// Small DOM building helpers. Every view builds nodes with these instead of
// parsing markup, so no dynamic string ever becomes HTML.

const svgNamespace = 'http://www.w3.org/2000/svg';
const eventAttribute = /^on/i;
// Listeners are tracked per node so re-rendering a reused node with the same
// handler does not attach it twice. A WeakMap keeps the node collectable.
const attachedListeners = new WeakMap();

function refuseEventAttributes(names) {
  for (const name of Object.keys(names ?? {})) {
    if (eventAttribute.test(name)) {
      throw new TypeError(`Event attribute "${name}" is not allowed; pass it in the on map instead.`);
    }
  }
}

function bindListeners(node, handlers) {
  for (const [type, handler] of Object.entries(handlers ?? {})) {
    if (typeof handler !== 'function') {
      throw new TypeError(`The "${type}" listener must be a function.`);
    }
    let byType = attachedListeners.get(node);
    if (!byType) {
      byType = new Map();
      attachedListeners.set(node, byType);
    }
    let handlersForType = byType.get(type);
    if (!handlersForType) {
      handlersForType = new Set();
      byType.set(type, handlersForType);
    }
    if (handlersForType.has(handler)) continue;
    handlersForType.add(handler);
    node.addEventListener(type, handler);
  }
}

function applyOptions(node, options) {
  const { attrs, props, on, text: content } = options ?? {};
  refuseEventAttributes(attrs);
  refuseEventAttributes(props);
  for (const [name, value] of Object.entries(attrs ?? {})) {
    if (value === undefined || value === null) continue;
    node.setAttribute(name, value === true ? '' : String(value));
  }
  for (const [name, value] of Object.entries(props ?? {})) {
    node[name] = value;
  }
  if (content !== undefined && content !== null) node.textContent = String(content);
  bindListeners(node, on);
}

function appendChild(parent, child) {
  if (child === undefined || child === null || typeof child === 'boolean' || child === '') return;
  if (Array.isArray(child)) {
    for (const item of child) appendChild(parent, item);
    return;
  }
  parent.appendChild(child?.nodeType ? child : text(child));
}

function build(node, options, children) {
  applyOptions(node, options);
  for (const child of children) appendChild(node, child);
  return node;
}

// Creates a node from a tag name, or reuses an existing element and appends
// to it. Options: attrs, props, on (event listeners) and text.
export function element(target, options = {}, ...children) {
  const node = typeof target === 'string' ? document.createElement(target) : target;
  if (!node || node.nodeType !== 1) {
    throw new TypeError('element() needs a tag name or an existing element.');
  }
  return build(node, options, children);
}

// Creates an element in the SVG namespace, with the same options as element().
export function svg(target, options = {}, ...children) {
  const node = typeof target === 'string' ? document.createElementNS(svgNamespace, target) : target;
  if (!node || node.nodeType !== 1) {
    throw new TypeError('svg() needs a tag name or an existing SVG element.');
  }
  return build(node, options, children);
}

// Always a text node, so the value is shown exactly as given.
export function text(value) {
  return document.createTextNode(value === undefined || value === null ? '' : String(value));
}

// Conditional child. Pass functions to keep the children unbuilt when false.
export function when(condition, ...renders) {
  if (!condition) return null;
  const children = renders.map((render) => (typeof render === 'function' ? render() : render));
  return children.length === 1 ? children[0] : children;
}

// A DocumentFragment for list rendering, with the same child rules as element().
export function fragment(...children) {
  const container = document.createDocumentFragment();
  for (const child of children) appendChild(container, child);
  return container;
}

function templateChildren(children) {
  const flat = [];
  for (const child of children ?? []) {
    if (Array.isArray(child)) flat.push(...templateChildren(child));
    else flat.push(child);
  }
  return flat;
}

function buildTemplate(descriptor, insideSvg) {
  if (descriptor === undefined || descriptor === null || descriptor === false) return null;
  if (typeof descriptor === 'string' || typeof descriptor === 'number') return text(descriptor);
  if (descriptor.nodeType) return descriptor;

  const { tag, svg: svgFlag, children, ...options } = descriptor;
  if (typeof tag !== 'string' || !tag) {
    throw new TypeError('template() needs a tag on every descriptor.');
  }
  const useSvg = svgFlag ?? insideSvg;
  const node = useSvg ? document.createElementNS(svgNamespace, tag) : document.createElement(tag);
  applyOptions(node, options);
  for (const child of templateChildren(children)) {
    const built = buildTemplate(child, useSvg);
    if (built) node.appendChild(built);
  }
  return node;
}

// Builds a nested node tree from plain descriptors. Children inherit the SVG
// namespace from their parent, which keeps the plan drawing declarative.
export function template(descriptor) {
  return buildTemplate(descriptor, false);
}
