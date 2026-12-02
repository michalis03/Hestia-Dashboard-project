# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-02

### Added

- The `hestia-community` Lovelace card, which organises a home's devices by room, with a
  graphical editor, configuration validation and room discovery from Home Assistant areas,
  devices and entities. Rollup bundles it into `dist/hestia-community.js`.
- A styled version banner in the browser console and a `window.customCards` entry, so the
  card appears in Home Assistant's card picker.
- Entity rows that show states through `hass.formatEntityState` with the entity icon, and
  open the more-info dialog on click, Enter or Space.
- A quick toggle for `light`, `switch`, `fan` and `input_boolean` rows.
- Theming through Home Assistant theme variables, a responsive grid, truncation with a
  tooltip and a clear empty state that points to the editor.
- A translation helper with English and Greek strings for the card, editor and discovery.
- Room summary chips for lights that are on, temperature and humidity, and open doors and
  windows.
- A climate panel with the current and target temperature, the HVAC mode and plus and minus
  controls.
- A first-run onboarding wizard that lets an administrator choose rooms and devices.
- Room ordering and `mdi:` room icons, with the configuration schema moved to `version: 2`
  and a migration from `version: 1`.
- An optional day timeline module for today's events of the configured entities.
- An optional floor plan module that draws room areas over a `/local/` image and glows a
  room while one of its lights is on.
- An optional sun-following theme with day, dusk and night palettes.
- Editor and discovery tests for first-time setup, saved configurations, renaming rooms,
  disappearing entities, duplicate entities and an empty home.
- A README for users, a contributing guide, a security policy and issue templates for bug
  reports and feature requests.
- Release documentation in `docs/releasing.md` and a release helper in
  `scripts/release-info.js` that checks a tag against the `package.json` version and
  extracts release notes from this file.
