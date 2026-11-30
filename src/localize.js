import en from './translations/en.json' with { type: 'json' };
import el from './translations/el.json' with { type: 'json' };

const translations = { en, el };
const fallback = 'en';

export function localize(hass, key, params) {
  const language = (hass?.locale?.language ?? fallback).split('-')[0].toLowerCase();
  const strings = translations[language] ?? translations[fallback];
  let text = strings[key] ?? translations[fallback][key] ?? key;
  for (const [name, value] of Object.entries(params ?? {})) {
    text = text.replaceAll(`{${name}}`, String(value));
  }
  return text;
}
