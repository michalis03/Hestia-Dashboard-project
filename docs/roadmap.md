# Roadmap

This is the backlog for the public release. Each item becomes one GitHub issue (see `AGENTS.md`, "Working from the backlog"). When an item has an issue, replace `[ ]` with `[issue #N]`.

## Release status

v0.1.0 was released on 2026-12-02, v0.1.1 and v0.1.2 followed the same day as bug-fix releases. Every item below whose issue closed before its milestone release shipped in that release; later work is noted with its own pull request.

## Change of direction — 2026-12-02

v0.1.x shipped a room list card. That was the wrong product. The goal was always a public version of **Hestia**, the full home app the maintainer runs himself: an app shell with tabs, a drawn house, climate, music and system, in one card on an ordinary Home Assistant dashboard.

The milestones below replace the old v0.2.0 / v0.3.0 plans. The old items shipped in v0.1.0 and are kept at the bottom for history. `#49` (catalog submission) stays open and unchanged.

**What stays as it is:** the repository, the card type `custom:hestia-community` (existing installs upgrade in place), Marketplace and HACS packaging, the release pipeline and its gates, area discovery, the onboarding wizard with its editor path and its direct dashboard save, and the English and Greek translations. Configs written under schema version 2 will be migrated automatically when the app arrives, not rejected. The bundle stays a single file; the multi-resource loading of the reference does not apply here.

**Acceptance bar for the look:** faithful visual parity with the reference app. Warm paper and terracotta, the card language, the plan drawing, the same themes. When in doubt, match the reference.

**Licensing note for every item:** the reference is private material. Its data never enters this repository. No entity ID, label, mood name, phrase or coordinate from it may appear in code, tests, docs, issues or commits. Everything is discovered from the user's Home Assistant or set in the user's configuration.

### Milestone discipline

Each milestone ships as its own release and is live-tested by the maintainer before the next one starts. Each item below is one issue and one pull request. A milestone ends with a release-preparation pull request (version bump plus `CHANGELOG` entry), which the Release Manager merges, tags and publishes, with the maintainer acting only as the fallback described in `AGENTS.md`.

**Before the first v0.4.0 item:** the `v0.4.0`, `v0.5.0` and `v1.0.0` milestone labels do not exist yet, and `AGENTS.md` currently lists only `v0.1.0`–`v0.3.0`. The maintainer needs to create the three labels and add them to the label list in `AGENTS.md`; until then these items cannot be opened under their milestones.

### Maintainer decisions — 2026-12-02

These settle the open questions from the reference. They bind the items below.

1. **No invented explanations.** The System tab shows a next-run time and a last-triggered time. No prose about why a run was skipped or why it did not happen.
2. **Watch lists: discover first, narrow optionally.** Candidates come from discovery — low batteries, unavailable devices, pending updates, connectivity problems. An optional watch list in the editor narrows them. With no list set the defaults stay quiet: only actual problems are shown, never every device.
3. **"House empty" and similar switches are the user's.** Optional editor fields where the user picks their own on/off entity (`input_boolean` or any binary on/off entity). With nothing set, that behaviour is off and hidden — never guessed.
4. **Commute and travel times are out of scope** for v1.0.0.
5. **Presence is an optional mapping.** The editor can map a `person` entity to the Home Assistant user. With no mapping, the greeting uses the Home Assistant user's name and every presence-dependent feature is hidden.
6. **The System tab degrades.** Automations and `update.*` entities are always shown. Backups and network status appear only when matching entities are discovered; with none, the tab is automations and updates only.
7. **No dynamic `innerHTML`.** Keep the repository rule. A small DOM and template helper is the first v0.4.0 issue, before the shell, so every tab is built on it. Visual parity with the reference remains the bar.
8. **One bundle.** The reference's multi-resource loading is not ported.

---

## v0.4.0 — the app, the house, the look (phase 1)

The first milestone is what makes it Hestia: the helper everything is built on, the shell, the styling, and the House tab with a plan you can draw.

### [ ] DOM and template helper
Every tab is built on one small helper, so no view ever sets `innerHTML` with dynamic content. Add a builder that creates elements, text nodes, attributes and event listeners, accepts arrays and conditional children, and returns a `DocumentFragment`; on top of it, a template function for the markup-heavy pieces (the plan SVG, cards) that still builds nodes rather than parsing strings. Plain DOM APIs, no runtime dependency. Tests: a nested tree builds the expected nodes without touching `innerHTML`; text is set as text and never parsed; listeners attach once and survive a re-render that reuses a node; children render in order; empty, `null` and falsy children are skipped; and a source test fails the suite if `innerHTML` appears in `src/` with anything other than a literal.

### [ ] Config schema v3 and migration
Move the configuration to `version: 3`. It carries the app settings the tabs need: theme choice, optional web fonts, weather entity, the optional shopping list entity, the optional media player, announcements target and phrases, moods, the optional watch list, the optional "house empty" on/off entity, the optional person-to-user mapping, and the plan (`rooms`, `walls`, `devices`, `doors`, `fixtures`). Migrate `version: 2` room lists into v3 rooms, so an existing install keeps working and keeps its room names, order and icons. Reject unknown fields, duplicate room IDs and duplicate entity IDs, and keep the existing validation messages. Tests: a v1 config, a v2 config with rooms and icons, an empty config, each rejection path, and that every optional app field can be absent without invalidating the config.

### [ ] App shell, rail and header
Replace the room grid with the app shell. A left rail with Home, House, Climate, Music and System, plus Assist (Auto returns with ambient mode, #84), collapsing to a compact bar on phones. A header with a greeting, a large clock and the date, a weather chip that also shows the inside temperature, and a voice/Assist button that fires `hass-action` for Assist. The greeting uses the Home Assistant user's name unless a person is mapped to that user in the configuration, in which case the person's name is used. Tabs are rendered client-side inside one element; no routing that changes the URL. Tests: the rail renders in order and marks the active tab, the greeting falls back to the user name and follows a mapping when one is set, the clock updates, the weather chip degrades cleanly when the weather entity is missing, and a narrow viewport collapses the rail.

### [ ] Styles and the eight themes
Port the visual language: warm paper and terracotta by default, the card and surface treatment, the typography scale, the plan look. Implement all eight theme choices — Follow the sky, Match device, Daylight, Dusk, Midnight, Aegean, Olive grove and Graphite — as CSS custom properties on the card host. Follow the sky blends day, dusk and night from the `sun.sun` elevation, exactly as the reference does. Use a system font stack by default, with an opt-in setting that loads Fraunces and Figtree from the network; with the setting off there must be zero external requests. Tests: every theme sets its variables, sun-following picks the right palette at representative elevations, the font opt-in adds or omits the stylesheet link, and no external URL is present when the setting is off.

### [ ] House tab: the plan
Draw the floor plan as SVG from the configuration: walls as line segments, rooms as polygons with labels at their label point, doors, fixtures, and device markers. Show temperature and humidity per room where discovery or configuration provides them, and a status strip with chips for open doors, motion, room temperatures and an all-lights-off state. Tapping a light marker toggles it; holding it opens the quick controls (brightness, colour or colour temperature where the light supports them, and a link to more-info); tapping a room opens its panel. Tests: the SVG is built from a synthetic plan, a tap calls `homeassistant.toggle`, a long press opens controls without toggling, a room tap opens the panel, markers reflect state changes without a full re-render, and the chips hide when their data is absent.

### [ ] House tab: the default layout
When no plan has been drawn, generate one from the configured areas so the tab works out of the box: lay the rooms out in a grid sized by the number of areas, give each a sensible label point, and place each discovered light inside its room's polygon. The layout must be deterministic and must not look like any particular home. Tests: a synthetic home with areas produces a plan whose rooms are inside the viewbox and non-overlapping, every area gets a room, rooms without lights still render, and an empty home produces an empty-state plan rather than a broken drawing.

### [ ] House tab: the plan editor
Adapt the existing floor-plan editor to the new model. Draw rooms as polygons by placing points, draw walls as segments, move and remove devices, place doors and fixtures, and snap to a grid. Add an undo stack for plan edits. Refuse an area or device that names an unknown room, and keep all edits inside the viewbox. Save the result into the card configuration through the same `config-changed` path the card editor uses, and through the direct dashboard save when the user is an administrator outside edit mode. Tests: placing points builds a polygon, wall segments join, a device can be moved and removed, undo restores the previous state, out-of-bounds input is clamped, unknown room references are rejected, and both save paths emit the right shape.

### [ ] House tab: the room panel
A room panel that opens from the plan or the room list: the room's lights with their controls, its temperature and humidity, its climate entity if it has one, its motion and door sensors, and a way back. Keep it keyboard accessible and dismissible. Tests: it opens and closes, lists exactly the room's entities, light controls call the right service, and it survives an entity disappearing while open.

### [ ] Wizard extended to set up the app
Grow the three-step onboarding wizard to configure the app, not just rooms: choose the weather entity, the theme, the optional shopping list, the optional media player, the announcement target and phrases, and the moods. Add the optional app fields — the watch list, the "house empty" entity and the person-to-user mapping — each with a clear "leave empty" path so the defaults stay quiet. Keep the existing steps and their behaviour. Keep both save paths — the editor's `config-changed` and the administrator's direct dashboard save — and keep every refusal path: no candidate, more than one candidate, YAML mode, rejected save, and no write at all for a non-admin. The wizard must produce a valid `version: 3` configuration. Tests: the new steps render and persist, an unset optional field leaves the config valid and the behaviour hidden, an existing v2 setup opens with its rooms pre-filled, and all five refusal paths still hold.

---

## v0.5.0 — the day and the climate (phase 2)

### [ ] Home tab: today's timeline
The timeline from v0.1.0 becomes a Home tab module: today's events for the chosen entities on a horizontal track, with a readable list. Reuse the existing logbook implementation and its Unix-seconds handling. Tests: existing timeline tests keep passing against the new host, and an empty day shows a message rather than an empty track.

### [ ] Home tab: the hero and "needs you"
A hero block with the day's context, and a "Needs you" list built from discovery: low batteries, unavailable devices, pending updates, connectivity problems and open doors and windows. The optional watch list from the configuration narrows which devices are considered; with no list set, only actual problems are shown and a healthy home shows nothing. Nothing hard-coded, no explanation text. Each row opens more-info. Tests: a synthetic home with a low battery, an unavailable entity and an open door produces exactly those rows; a watch list narrows the set; a healthy home produces an empty state; a discovered row disappears when the condition clears.

### [ ] Home tab: moods
User-picked scenes and scripts shown as mood buttons with a name, an icon and a colour, each running its service or script, with an optional confirmation. Configured in the wizard and the card editor, never in code. Tests: a mood runs the right service, a confirmation is required when configured, a script mood calls `script.turn_on`, and the buttons render from configuration alone.

### [ ] Home tab: shopping list and announcements
A shopping list backed by any `todo` entity the user chooses, using the todo websocket calls, and optional announcements sent to a user-chosen `notify` service or TTS target with editable phrases. Both off unless configured. Tests: the list subscribes and renders items, adding and ticking an item calls the right websocket, announcements call the configured target with the chosen phrase, and neither feature appears or calls anything when unconfigured.

### [ ] Climate tab
Climate entities with current and target temperature, HVAC mode, the plus and minus controls from the existing panel, and plain comfort advice derived from temperature and humidity. Respect `min_temp`, `max_temp` and `target_temp_step`. Handle several climate entities, and a home with none. Tests: controls call `climate.set_temperature` within limits, the mode selector calls `set_hvac_mode`, advice changes with temperature and humidity, and a home with no climate entity shows an empty state.

---

## v1.0.0 — music, system, and the finish (phase 3)

### [ ] Music tab
Control for one user-chosen `media_player`: what is playing, artwork, play/pause, previous and next, volume, and source selection where the entity supports it. Tests: transport calls the right services, the now-playing block renders from a synthetic state, volume respects the entity's limits, and a missing player shows an empty state.

### [ ] System tab
Automations with their **next-run time and last-triggered time**, read from the automation configuration where Home Assistant exposes it. No prose about why a run did or did not happen — only the two times, and an honest dash when a time is unknown. `update.*` entities always appear. Backups and network status appear only when matching entities are discovered, and with none the tab shows automations and updates alone. Tests: automation rows show both times for a synthetic config, a YAML-only automation degrades to a dash without breaking the tab, update entities always render, and each optional section hides when its entities are absent.

### [ ] Ambient mode
A full-screen, dimmed display for a wall tablet: large clock, the day's essentials, and a wake on touch. On by default only for coarse-pointer screens above a width threshold, configurable, and never on for ordinary desktop use. The optional "house empty" entity can suppress it. Tests: the threshold decision, the idle timer firing, a touch waking it, the setting forcing it on or off, and suppression when the configured entity says the house is empty.

### [ ] Final docs and synthetic screenshot
Rewrite the README around the app: what it is, the tabs, the themes, the plan editor, the wizard, the configuration reference for schema v3, the migration note, troubleshooting, and the privacy note. Replace the preview with a synthetic screenshot of the app, captioned as synthetic. Update `docs/validation.md` to describe what is verified and what is not, and keep the live-test entries honest. Tests: the documented configuration example validates against the schema, and every screenshot asset is synthetic.

---

## Explicitly out of scope

- **Commute and travel times.** No external travel-time integration in v1.0.0.
- **Invented explanations for automation behaviour.** Times only.
- **The reference's data of any kind**, including its curated device lists, room names, moods, phrases and plan coordinates.
- Any other Hestia product variant, and private extras modules that are not part of this repository.

---

## v0.3.0 history — the old plan

Superseded by the milestones above. Kept for the record.

Issues #16–#18 shipped in v0.1.0. #19 closed with the Marketplace packaging in PR #50; the catalog submission is tracked in #49, which stays open and needs the maintainer's own account.

### [issue #16] Day timeline module
An optional module that shows today's events for the selected entities on a horizontal timeline, using the Home Assistant history and logbook APIs through `hass.callWS`.

### [issue #17] Floor-plan editor
An optional module where the user uploads or draws a simple floor plan, places room areas on it and sees lights glow on the plan.

### [issue #18] Sky-following theme
An optional theme that changes the card's colours with `sun.sun`, keeping WCAG AA contrast in every phase.

### [issue #19] Home Assistant Marketplace packaging
Repository-side packaging shipped in PR #50. The catalog submission is #49.

## v0.2.0 history — the old plan

Superseded. Issues #12–#15 all shipped in v0.1.0.

### [issue #12] Room summary chips
### [issue #13] Climate panel
### [issue #14] First-run onboarding wizard
### [issue #15] Room ordering and icons
