import assert from 'node:assert/strict';
import { test } from 'node:test';

const defined = new Map();
let defineCalls = 0;

globalThis.HTMLElement = class {};
globalThis.customElements = {
  get: (name) => defined.get(name),
  define: (name, constructor) => {
    if (defined.has(name)) throw new Error(`${name} was defined twice.`);
    defined.set(name, constructor);
    defineCalls += 1;
  },
};
globalThis.window = globalThis;

const bannerCalls = [];
const originalInfo = console.info;
console.info = (...args) => bannerCalls.push(args);

await import(new URL('../src/card.js?first-load', import.meta.url));
await import(new URL('../src/card.js?second-load', import.meta.url));

console.info = originalInfo;

test('logs one styled banner line per load', () => {
  assert.equal(bannerCalls.length, 2);
  for (const [format, ...styles] of bannerCalls) {
    assert.match(format, /Hestia Community Edition/);
    assert.match(format, /v\S+ $/);
    assert.ok(format.includes('%c'));
    assert.ok(!format.includes('\n'));
    assert.equal(styles.length, 2);
    assert.ok(styles.every((style) => style.length > 0));
  }
});

test('registers the elements once even when the module is loaded twice', () => {
  assert.equal(defineCalls, 3);
  assert.deepEqual([...defined.keys()].sort(), [
    'hestia-community',
    'hestia-community-editor',
    'hestia-community-onboarding',
  ]);
  assert.deepEqual(window.customCards, [{
    type: 'hestia-community',
    name: 'Hestia Community Edition',
    description: 'Discover devices and organize them by room.',
    preview: true,
  }]);
});
