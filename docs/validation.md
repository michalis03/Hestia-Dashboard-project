# Validation and publication status

The Community Edition tree starts from fresh Git history. It contains newly written code and synthetic examples. The existing private implementation remains the reference for future feature work. Review rights and third-party notices before copying any of its source or assets.

The Community Edition is licensed under MIT. Preserve the copyright and license notice when redistributing the source or bundle. Rollup is a build dependency and the emitted bundle contains the project’s source.

## Verified

- Unit tests cover configuration validation, duplicate bindings, no-area discovery and registry area precedence.
- Two local builds produced byte-identical bundles. The dependency audit reported zero known vulnerabilities. The source, docs, examples, tests and built bundle passed a targeted check for household entity IDs, credential patterns and private addresses.
- A loopback Home Assistant Core 2026.11.1 installation loaded the built asset. The graphical Lovelace editor discovered a synthetic temperature entity, applied the selection, and saved the card. A separately authenticated Chromium session with a narrow viewport showed the saved room and entity and the original neighboring card.
- A browser fixture exercised the missing-to-present state transition without losing the saved binding.
- The build replaces the `__HESTIA_VERSION__` placeholder with the `package.json` version and fails when a placeholder is left in the bundle. Unit tests cover the one-line styled version banner and that the card is registered once when the module is evaluated twice.
- Synthetic-DOM tests cover states formatted by `hass.formatEntityState` with a raw-state fallback, `ha-state-icon` updates including missing entities, and `hass-more-info` from a click, Enter and Space.
- Synthetic-DOM tests cover the quick toggle: only `light`, `switch`, `fan` and `input_boolean` rows get one, it follows state changes in place, unavailable entities are disabled, missing entities are hidden, the accessible label names the entity, and activating it calls `homeassistant.toggle`.
- Synthetic-DOM tests cover the empty state and its pointer to the editor, the full-name tooltip on truncated rows, Home Assistant theme variables in the card styles, and the one-column-to-multi-column grid rules.
- Unit tests cover the translation helper: English fallback without a locale or for an unknown language, Greek selection including a regional tag, parameter interpolation, a missing key, and that every key in `en.json` exists in every other translation file.
- Synthetic-DOM tests cover the editor's first-time setup, reopening a saved configuration, renaming a room, keeping an entity that disappeared, not offering an entity twice, an empty home and an invalid saved configuration; discovery tests cover area precedence, an empty home, an entity disappearing and each entity appearing once.
- Unit tests cover room summaries: lights that are on, open doors, windows and generic openings, the first temperature and humidity sensor in room order, and rooms without states.
- Synthetic-DOM tests cover the room header chips, hidden chips for rooms without data, formatted temperature and humidity values, Greek labels, and in-place updates that keep the same chip and row elements.
- Synthetic-DOM tests cover the climate panel: formatted current and target temperatures, the HVAC mode, plus and minus calls to `climate.set_temperature`, the step default, minimum and maximum clamping, disabled controls for unavailable entities, hidden controls for missing ones and localized labels.
- Synthetic-DOM tests cover the first-run onboarding wizard: it appears only when the card has no configuration, shows rooms discovered from areas, asks non-admins to contact an administrator or use the card editor, lets an administrator choose rooms and devices, rename and reorder rooms, refuses to apply when no device is selected, is localized into Greek, is not shown when a saved configuration exists, and recovers when the area and entity registries arrive after an empty first `hass`.
- Synthetic-DOM tests cover the wizard's two save paths with a mocked `hass.callWS`. In the card editor the wizard runs the same three steps and emits `config-changed` with the full configuration, for an administrator and a non-admin alike. On the dashboard an administrator's **Apply to this card** reads `lovelace/config`, finds the only Hestia card without a configuration in the current view, writes the whole dashboard back with `lovelace/config/save`, and re-reads it so the card renders the stored configuration. Tests cover a masonry view, a sections view and a card nested inside a stack, each changing only the intended card and leaving the rest of the dashboard identical; `url_path: null` for the default dashboard and a custom dashboard's `url_path`; and refusal with zero or two or more candidate cards, in YAML mode, and after a rejected save, each showing the editor fallback. A non-admin makes no websocket call at all.
- Unit tests cover the version 2 configuration schema, the migration from version 1 and room icon validation; synthetic-DOM tests cover the editor's room move buttons (saved order, end states, unapplied edits kept), the room icon input and its rejection of anything that is not an `mdi:` icon, and the card's room icon.
- Unit tests cover the version 3 configuration schema and migration: version 1 and version 2 documents migrate in memory to version 3 with their room order, icons and entity lists intact, a version 3 room list with every optional app field absent is valid, every optional app field is accepted when present, and the schema rejects unknown fields, duplicate room and entity IDs, a theme outside the eight ids, malformed announcements, a mood with neither or both of a service and a script, duplicate or invalid watch-list entities, an invalid presence mapping, and plan shapes including a room ID that is not configured.
- Synthetic-DOM tests cover the optional day timeline: it is off unless `timeline: true`, requests today's logbook events for the configured entities through `hass.callWS`, renders one marker and one entry per event, requests only once while `hass` keeps updating, ignores a response from a render that has been replaced, shows an empty message, survives a rejected request and is localized into Greek.
- Synthetic-DOM tests cover the optional floor plan: the card draws the saved `/local/` image and the room areas at their percentage positions, grows the coordinate box to the image's own aspect ratio when it loads, glows a room while any of its lights is on, opens more-info for the room's first light, and localizes the labels; the editor restores a saved plan, places a room by clicking the preview, keeps areas inside the plan at the edges, removes a room while keeping the image, refuses an image outside `/local/` and an area naming an unknown room, and localizes its controls; unit tests cover the floor plan layout validation.
- Unit tests cover floor plan image path validation on the percent-decoded value: encoded and mixed-case `..` traversal, double encoding, a malformed escape sequence and whitespace are rejected, while a plain `/local/` path and an encoded separator that stays inside `/local/` are accepted and stored decoded.
- Synthetic-DOM tests cover the optional sun theme: the card selects the day, dusk or night palette from the `sun.sun` elevation, switches it in place, keeps the Home Assistant theme when `sun.sun` is missing or unusable, and clears the palette when the option is removed; unit tests cover the phase thresholds and WCAG AA contrast for every text pair in all three palettes.
- Unit tests cover the release helper: valid and invalid tags, a tag that does not match the `package.json` version, notes extraction for a released version, a missing section and an empty section. With `package.json` at `0.1.0`, `node scripts/release-info.js check-tag v0.1.0` passed, `node scripts/release-info.js check-tag v0.1.1` failed, and `node scripts/release-info.js notes` printed the `[0.1.0]` section.
- The `Release Hestia` workflow ran on the `v0.1.0` tag at `1daa5c0` and every step passed. Its tag check accepted `v0.1.0` against `package.json` 0.1.0, and it published the GitHub release for `v0.1.0` with `hestia-community.js` attached and the `[0.1.0]` changelog section as its notes.
- The HACS validation step in CI passed on `main` with the released `hestia-community.js` asset present, and it is blocking again now that the release exists.
- Synthetic-DOM tests cover the three v0.1.1 bug fixes: logbook `when` values in Unix seconds are converted once and then used for sorting, marker positions and the marker and list text, an ISO timestamp still works and an event with an invalid date is dropped; discovery skips `entity_category` `diagnostic` and `config` entities in an area, while a diagnostic entity that a room configuration lists explicitly still renders; and the final onboarding button reads "Apply to this card" with a status message that names the Home Assistant steps needed to save, while the configuration is still emitted as a `config-changed` event. These are fixes covered by the suite (110 tests at `db14f36`), and all three were subsequently re-tested in a live Home Assistant 2026.11.3 installed through the Marketplace, where each passed: timeline events appeared at their real local times in ascending order, with markers distributed across the track rather than clustered at one end and with matching marker titles; the wizard offered no diagnostic or config entities with every area selected; and the final button read "Apply to this card" and, outside edit mode, showed the honest message that the card cannot save itself along with the Home Assistant steps to save. This was one installation, one browser and one language.
- With `package.json` at `0.1.1`, `node scripts/release-info.js check-tag v0.1.1` passed, `node scripts/release-info.js check-tag v0.1.2` failed, and `node scripts/release-info.js notes` printed the `[0.1.1]` section. `v0.1.1` was subsequently tagged, and its GitHub release was published from that commit with `hestia-community.js` attached and the `[0.1.1]` changelog section as its notes.
- The `Release Hestia` workflow ran on the `v0.1.1` tag at `c1593b8` and every step passed. Its tag check accepted `v0.1.1` against `package.json` 0.1.1, and it published the GitHub release for `v0.1.1` with `hestia-community.js` attached and the `[0.1.1]` changelog section as its notes.
- With `package.json` at `0.1.2`, `node scripts/release-info.js check-tag v0.1.2` passed, `node scripts/release-info.js check-tag v0.1.3` failed, and `node scripts/release-info.js notes` printed the `[0.1.2]` section. `v0.1.2` was subsequently tagged at `94fc5d8`, and its GitHub release was published from that commit with `hestia-community.js` attached and the `[0.1.2]` changelog section as its notes.
- The `Release Hestia` workflow ran on the `v0.1.2` tag at `94fc5d8` and every step passed. Its tag check accepted `v0.1.2` against `package.json` 0.1.2, and it published the GitHub release for `v0.1.2` with `hestia-community.js` attached and the `[0.1.2]` changelog section as its notes.
- The onboarding wizard's save paths were re-tested in one installation of a live Home Assistant 2026.11.3 installed through the Marketplace, running the v0.1.2 resource, and three paths passed. On a panel view containing a single unconfigured Hestia card, an administrator's **Apply to this card** saved straight to the storage dashboard, changed only that card, left the other views untouched, and after a reload the card rendered the saved rooms instead of the wizard. On a masonry view containing more than one unconfigured Hestia card, **Apply** showed the editor fallback message and the dashboard configuration was unchanged, so no write took place. In edit mode the card editor ran the wizard, and **Apply** followed by the dialog's **Save** stored the configuration on that card only while the other card stayed untouched. Non-admin users, YAML-mode dashboards, sections views and cards nested inside stacks were not exercised live and remain covered only by the synthetic-DOM tests with a mocked `hass.callWS`. This was one installation, one browser and one language.

## Pending

Additional browser engines, non-admin permissions, and feature coverage beyond the first room overview remain to be tested.

Installing the card through HACS as a custom repository and upgrading it through HACS have not been tried, and neither flow has been exercised in a live Home Assistant UI. A Marketplace upgrade of an existing installation to 0.1.1 was exercised in a live Home Assistant UI.

The version banner and the card-picker entry have not been observed in a live Home Assistant installation.

Formatted states, state icons and the more-info dialog have not been checked in a live Home Assistant installation.

The quick toggle has not been used against a live Home Assistant instance.

The Greek translations have not been reviewed by a native speaker.

Light and dark theme appearance, the responsive grid, the empty state and native name tooltips have not been checked in a live Home Assistant installation or a real browser.

The editor flows covered by the new tests have not been exercised in a live Home Assistant installation.

The room summary chips have not been checked in a live Home Assistant installation.

The climate panel has not been checked in a live Home Assistant installation.

The first-run onboarding wizard's administrator check has not been tried with a real non-admin user.

The onboarding wizard's direct dashboard save has not been exercised for non-admin users, YAML-mode dashboards, sections views or cards nested inside stacks; synthetic-DOM tests with a mocked `hass.callWS` remain the only coverage for those, and whether Home Assistant reports the dashboard mode for every dashboard is not proven.

Room ordering and room icons have not been checked in a live Home Assistant installation.

The day timeline has been seen in only one installation and one timezone.

The floor plan has not been checked in a live Home Assistant installation or with a real uploaded image; its click-to-place interaction has only been exercised in a synthetic DOM.

The sun theme has not been viewed in a live Home Assistant installation or a real browser; its contrast is computed from the palette values rather than measured on screen.

[Home Assistant custom card documentation](https://contributors.home-assistant.io/frontend/custom-ui/card/) · [Marketplace dashboard packaging](https://contributors.home-assistant.io/marketplace/guides/dashboard/)
