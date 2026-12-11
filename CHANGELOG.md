# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.0] - 2026-12-10

Hestia Community Edition is a Home Assistant dashboard app in one card. Add
`custom:hestia-community` to a panel view and it fills the screen: a rail with five tabs on
the left, a header across the top, and the day, the house, the climate, the music and the
system inside the same card. It has no runtime dependencies and stores its configuration in
your own Lovelace dashboard.

### Added

- The app shell: Home, House, Climate, Music and System tabs in one card, a header with the
  greeting, clock, date, weather, inside temperature and an Assist button, keyboard tab
  navigation, and a compact rail on narrow screens.
- The Home tab: a hero with the greeting, date and weather, the "Needs you" list of problems
  from configured rooms (grouped by device and capped with a "+N more" line), moods with a
  service or a script and an optional confirmation, a shopping list on a `todo` entity,
  announcement buttons, and an optional timeline of today's logbook events.
- The House tab: a floor plan drawn from the configuration or generated from your rooms,
  room markers and summaries, device markers, a status strip, and a room panel with light and
  climate controls.
- The plan editor: draw rooms, walls, doors and fixtures, place devices, move markers with the
  keyboard, and undo.
- The Climate tab: one card per climate entity with current and target temperature, HVAC mode,
  plus and minus controls inside the entity's limits, a mode selector, and a comfort line.
- The Music tab: one configured player with now playing, artwork, transport, volume within the
  entity's limits and source selection.
- The System tab: automations with their next-run and last-triggered times, updates, and
  backup and network sections when those entities exist.
- Eight themes: Follow the sky, Match device, Daylight, Dusk, Midnight, Aegean, Olive grove and
  Graphite.
- Ambient mode: a dimmed, full-screen clock, date and weather for a wall tablet, with a
  configurable idle period, wake on touch, automatic enabling for coarse-pointer screens at
  least 1024 px wide, and suppression by a configured "house empty" entity.
- A first-run setup wizard that discovers rooms and devices, lets an administrator apply the
  setup straight to the dashboard, and falls back to the card editor.
- The version 3 configuration schema, with optional fields for the theme, weather, shopping
  list, media player, announcements, moods, watch list, house-empty entity, presence mapping,
  plan and ambient mode.

### Changed

- The room list from the 0.4.x card now lives in the House tab; the card header and rail are
  shared by every tab.
- Version 1 and 2 configurations, which contain only rooms, are read as version 3 in memory
  with the same room order, icons and entities. Saving through the editor writes version 3;
  add app fields by setting `version: 3`.
- The card editor exposes the theme, weather, shopping list, media player, announcements, moods,
  watch list, house-empty entity and person mapping for an existing configuration. Ambient mode
  and web fonts are set in the code editor.

### Fixed

- The Home tab no longer draws the greeting, date and Assist twice: the hero keeps the greeting
  and date and the rail keeps the single Assist, while the other tabs keep the full header.
- The "Needs you" list ignores diagnostic and config entities and anything outside a Hestia
  room, groups problems by device and caps the list at five rows with an exact "+N more" line.
- The card editor no longer lists every room twice.
- Room labels on the plan move clear of device markers, and the plan and plan editor scale to
  the viewport height.

## [0.5.0] - 2026-12-08

### Added

- The Home tab: today's timeline for the configured entities, a hero block with the greeting,
  date, weather and inside temperature, the "Needs you" list of discovered problems, moods
  configured with a service or a script and an optional confirmation, an optional shopping list
  built on a `todo` entity, and announcement buttons built from configured phrases.
- The Climate tab: one card per climate entity with its current and target temperature and HVAC
  mode, plus and minus controls that respect the entity's step and limits, a mode selector built
  from the entity's own `hvac_modes`, and a plain comfort line computed from the current
  temperature and humidity.

### Changed

- The Home and Climate rail tabs now show real content; the Music and System tabs remain
  placeholders.
- The "Needs you" list ignores diagnostic and config entities and anything outside a Hestia
  room, groups problems by device and caps the list at five rows with an exact "+N more" line.

## [0.4.2] - 2026-12-08

### Fixed

- The Home tab's "Needs you" list now shows only actionable problems from Hestia rooms: it
  skips diagnostic and config entities and anything outside a configured room, groups problems
  by device with every kind on that device, and caps the list at five rows with an exact
  "+N more" line. The card editor's Unassigned devices list likewise omits diagnostic and
  config entities.

## [0.4.1] - 2026-12-05

### Fixed

- Room labels on the House plan no longer sit under device markers. A label stays inside its room
  polygon and moves to the nearest position that clears every marker; device coordinates are
  unchanged.
- The House plan and the plan editor now scale to the viewport height, so the editor toolbar
  stays visible instead of being pushed off screen.
- Existing installations can change every app setting from the card editor, and the README's
  options table describes the eight themes and the legacy `sun` alias correctly.
- The card editor no longer lists every room twice: a saved room absorbs its discovered area,
  and only genuinely new areas are added.
- The dead Auto rail button is removed until ambient mode arrives (#84); Assist remains the
  only rail action.
- The room panel's action buttons and the card editor's inputs are styled with the Hestia theme
  variables instead of unstyled defaults.

## [0.4.0] - 2026-12-03

### Added

- The app shell: a five-tab rail, a header with the greeting, clock, weather and Assist action,
  and client-side tabs that keep the chosen view across a card re-render.
- The Hestia visual system: eight themes (daylight, dusk, midnight, Aegean, olive grove,
  graphite, sky and device match), shared styles and optional web fonts, all applied through
  the `--hestia-*` variables so the card follows light and dark mode.
- The House tab: an SVG floor plan with room polygons, walls, doors, fixtures and device
  markers, plus status chips. A home without a drawn plan gets a deterministic generated
  layout from its configured rooms.
- The plan editor: draw and close room polygons, join walls with endpoint snapping, place
  doors and fixtures, add, move and remove device markers, and undo the last twenty structural
  changes. Edits snap to a whole-percent grid and stay inside the viewbox; saving validates the
  plan and uses the card editor's `config-changed` path or the administrator's direct
  dashboard save, with every refusal kept.
- The room panel: open a room from the plan or the room list to control its lights (toggle,
  brightness, colour temperature and colour), adjust its climate target with the configured
  limits, read temperature, humidity, motion and door sensors, and close it with the visible
  button or Escape while focus returns to the opener.
- The setup wizard's app-settings step: weather entity, theme, shopping list, media player,
  announcements, moods, watch list, "house empty" entity and the person-to-user presence
  mapping, all optional and all persisted in a valid version 3 configuration.
- An internal DOM and template helper used by every new view. It changes no user-visible
  behaviour.

### Changed

- The card is now an app rather than a room list: the Home, House, Climate, Music and System
  tabs sit behind a rail, with the existing room overview kept in the House tab.
- The configuration schema is now version 3. Version 1 and version 2 configurations migrate
  automatically in memory, and existing installs are upgraded in place under the same
  `custom:hestia-community` card type.
- The card editor offers the plan editor for a saved configuration, and each room in the room
  list gains an **Open** control for the room panel alongside its existing summary chips and
  rows.

### Migration

- An existing install keeps its rooms, names, order and icons. It gains the new shell and the
  House tab; nothing needs to be recreated or re-added. A saved version 1 or 2 configuration
  is read and written as version 3 the next time the card saves.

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
