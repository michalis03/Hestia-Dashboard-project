import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const placeholder = '__HESTIA_VERSION__';

export function versionPlugin() {
  return {
    name: 'hestia-version',
    transform(code) {
      return code.includes(placeholder)
        ? { code: code.replaceAll(placeholder, version), map: null }
        : null;
    },
    generateBundle(options, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type === 'chunk' && output.code.includes(placeholder)) {
          this.error(`${output.fileName} still contains ${placeholder}.`);
        }
      }
    },
  };
}

export function jsonPlugin() {
  return {
    name: 'hestia-json',
    transform(code, id) {
      if (!id.endsWith('.json')) return null;
      return { code: `export default ${code};`, map: null };
    },
  };
}

export default {
  input: 'src/card.js',
  output: {
    file: 'dist/hestia-community.js',
    format: 'es',
  },
  plugins: [versionPlugin(), jsonPlugin()],
};
