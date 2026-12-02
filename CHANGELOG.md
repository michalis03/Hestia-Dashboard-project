# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.2] - 2026-12-02

### Added

- The first-run onboarding wizard can save its result. Inside the card editor the wizard runs the
  same three steps and emits `config-changed`, so the edit dialog's **Save** stores the chosen
  rooms and devices. On a dashboard, outside edit mode, an administrator's **Apply to this card**
  writes the configuration back through the `lovelace/config` websocket calls and re-reads it, so
  the card renders the stored configuration; a non-admin, an ambiguous target, a YAML-mode
  dashboard or a rejected save falls back to the editor instructions instead.

### Changed

- The README's installation and first-run setup text describes both wizard save paths and the
  cases that still fall back to the card editor.

## [0.1.1] - 2026-12-02

### Fixed

- Timeline events from `logbook/get_events` are read as Unix seconds, so they appear at their
  real time today instead of January 1970, and no longer pile up at the left edge of the
  timeline. A string or ISO timestamp still works, and an event with an invalid date is dropped.
- Discovery no longer offers `diagnostic` and `config` entities in the first-run onboarding
  wizard or the card editor, so internal entries such as a connection status or an update
  switch are not suggested as room devices. An entity that a saved room configuration lists
  explicitly still renders.
- The onboarding wizard's final button reads "Apply to this card" instead of "Create
  dashboard", and its status message no longer suggests that the card saved itself. It now
  names the Home Assistant steps: open Edit dashboard, then this card's editor (or add the card
  again from Add card) and press Save.

### Changed

- The README has a My-link install badge and a clearer installation section. A new
  `docs/marketplace.md` describes what the Home Assistant Marketplace downloads, adds and
  removes on install and uninstall, and what has not been verified.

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
