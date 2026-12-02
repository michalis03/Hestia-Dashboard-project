# Roadmap

This is the backlog for the public release. Each item becomes one GitHub issue (see `AGENTS.md`, "Working from the backlog"). When an item has an issue, replace `[ ]` with `[issue #N]`.

## Release status

v0.1.0 was released on 2026-12-02: [v0.1.0 release](https://github.com/michalis03/Hestia-Dashboard-project/releases/tag/v0.1.0). Every item below whose issue closed before the v0.1.0 release shipped in it; later work is noted with its own pull request.

## v0.1.0: first public release — released 2026-12-02

The goal: anyone can install Hestia through HACS, add the card, pick devices by room and use it daily.

Everything in this section shipped in v0.1.0.

### [issue #1] Release workflow
Add a GitHub Actions workflow that runs on tags matching `v*.*.*`. It runs the same checks as CI, fails if the tag doesn't match the `version` in `package.json`, builds `dist/hestia-community.js` and attaches it to a GitHub release with notes taken from `CHANGELOG.md`. Use `permissions: contents: write` for that workflow only. Add `CHANGELOG.md` in Keep a Changelog format. The maintainer creates the tag. The agent only adds the workflow and documents the release steps in `docs/releasing.md`.

### [issue #2] HACS validation in CI
Add the official `hacs/action` validation step with `category: plugin` to CI. Complete `hacs.json` with what HACS expects for a plugin repository: `name`, `filename`, `render_readme` and a minimum `homeassistant` version that matches what has been tested. List the repository settings the maintainer has to change by hand (description, topics, issues enabled) in a comment on the issue and label it `needs-maintainer`, rather than trying to change them.

### [issue #3] Version banner and card registration
Log a single styled `console.info` line with the card name and version when the bundle loads, with the version injected at build time from `package.json`. Register the card in `window.customCards` with a name, description and `preview: true`, so it shows up in Home Assistant's card picker. Add a test that the registration happens once, even if the module is loaded twice.

### [issue #4] Formatted states and more-info on tap
Show entity states with `hass.formatEntityState` (units, translations, dates), falling back to the raw state on older Home Assistant versions. Show the entity icon with `ha-state-icon`. Tapping an entity row fires `hass-more-info` for that entity. Rows are keyboard accessible: focusable, with Enter and Space opening more-info. Test with synthetic `hass` objects.

### [issue #5] Quick toggle for lights and switches
Add a toggle control to rows for `light`, `switch`, `fan` and `input_boolean` entities that calls `homeassistant.toggle`. The control reflects state changes without re-rendering the whole card and has an accessible label. Unavailable entities show as disabled.

### [issue #6] Theming and layout polish
Use Home Assistant theme variables throughout, so the card looks right in the default light and dark themes. Use a responsive grid: one column on phones, two or more on wide screens. Handle long names with ellipsis and a tooltip. Show a clear empty state with a pointer to the editor when no rooms are configured.

### [issue #7] Translation helper with English and Greek
Add a small `localize(hass, key, params)` helper that picks a language from `hass.locale.language` and falls back to English. Move every user-facing string in the card and the editor into `src/translations/en.json` and `src/translations/el.json`. Add a test that every key in `en.json` exists in every other language file.

### [issue #8] Editor tests and edge cases
Add tests for `src/editor.js` and `src/discovery.js` using a lightweight DOM (pin one exact `devDependency`, such as `linkedom` or `happy-dom`). Cover: first-time setup, re-opening a saved configuration, renaming a room, an entity that disappears, duplicate entities and an empty home. Fix any bugs the tests find in separate commits.

### [issue #9] README for users
Rewrite the README for people installing the card: what it is, a screenshot made with synthetic data, installing through HACS as a custom repository, manual installation, a configuration reference generated from `src/config.js`, troubleshooting (cache refresh, resource not loaded) and how to report a bug. Keep the developer notes in `CONTRIBUTING.md`.

### [issue #10] Issue templates and contributing guide
Add `.github/ISSUE_TEMPLATE/` with bug report and feature request forms that ask for the Home Assistant version, the Hestia version, the browser and a config with personal entity IDs removed. Add `CONTRIBUTING.md` (setup, tests, pull request rules, synthetic-data rule) and `SECURITY.md` (how to report privately).

### [issue #11] v0.1.0 release preparation
After every other v0.1.0 item is merged: bump `package.json` to `0.1.0`, write the `CHANGELOG.md` entry and update `docs/validation.md` with what was actually tested. Open the pull request and label it `needs-maintainer`, so the maintainer can test on a real Home Assistant instance, then tag and publish.

## v0.2.0: richer rooms

This milestone is complete: issues #12–#15 all shipped in v0.1.0. There is no separate v0.2.0 release planned.

### [issue #12] Room summary chips
Each room header shows short summaries computed from its entities: how many lights are on, the temperature and humidity if a sensor exists, and open doors or windows from `binary_sensor` device classes.

### [issue #13] Climate panel
For `climate` entities in a room, show the current and target temperature, the HVAC mode and a simple plus and minus control that calls `climate.set_temperature`. Respect the entity's `min_temp`, `max_temp` and `target_temp_step`.

### [issue #14] First-run onboarding wizard
When the card has no configuration, show a guided three-step setup inside the card: pick rooms from Home Assistant areas, pick devices for each room, then name and order the rooms. The wizard saves through the same `config-changed` flow as the editor and works for admin users only. Non-admins see a message asking an admin to set it up.

### [issue #15] Room ordering and icons
Let users reorder rooms in the editor (move up and down buttons, keyboard accessible) and choose an `mdi:` icon per room. Extend the config schema to `version: 2` with a migration from `version: 1` and tests for the migration.

## v0.3.0: the home at a glance

Issues #16–#18 shipped in v0.1.0 ahead of their planned milestone, and #19 closed with the Marketplace packaging in PR #50. Of #16–#19, the only open item is #49, the catalog submission that needs the maintainer's own account.

### [issue #16] Day timeline module
An optional module that shows today's events for the selected entities (lights on and off, doors, presence) on a horizontal timeline, using the Home Assistant history and logbook APIs through `hass.callWS`. Turned off by default.

### [issue #17] Floor-plan editor
An optional module where the user uploads or draws a simple floor plan, places room areas on it and sees lights glow on the plan. Store layout coordinates in the card configuration. Images stay on the user's Home Assistant instance and are never bundled.

### [issue #18] Sky-following theme
An optional theme that changes the card's colours with `sun.sun`: warm by day, dusk tones at sunset and a deep night palette after dark. It must keep WCAG AA contrast in every phase.

### [issue #19] Home Assistant Marketplace packaging
Follow the Home Assistant Marketplace dashboard guide to package the card for the Marketplace, in addition to HACS. Document anything that needs the maintainer's account and label it `needs-maintainer`. The repository-side packaging shipped in PR #50; the catalog submission is tracked separately in #49.
