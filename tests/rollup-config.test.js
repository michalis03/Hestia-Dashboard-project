import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { versionPlugin } from '../rollup.config.js';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('replaces the version placeholder with the package version', () => {
  const plugin = versionPlugin();
  const result = plugin.transform("const version = '__HESTIA_VERSION__';");
  assert.equal(result.code, `const version = '${version}';`);
  assert.equal(plugin.transform('const untouched = 1;'), null);
});

test('fails the build when a placeholder is left in the bundle', () => {
  const plugin = versionPlugin();
  const context = { error: (message) => { throw new Error(message); } };
  assert.throws(
    () => plugin.generateBundle.call(context, {}, {
      'hestia-community.js': { type: 'chunk', code: "const version = '__HESTIA_VERSION__';" },
    }),
    /still contains *__HESTIA_VERSION__/,
  );
  assert.doesNotThrow(() => plugin.generateBundle.call(context, {}, {
    'hestia-community.js': { type: 'chunk', code: `const version = '${version}';` },
  }));
});
