# Contributing to Hestia Community Edition

Hestia Community Edition is a Home Assistant Lovelace custom card written in plain
JavaScript. It is bundled with Rollup into `dist/hestia-community.js`. The project is MIT
licensed, and every contribution is accepted under that license.

## Setup

Use Node.js 22 or newer.

```sh
npm ci
```

The card has no runtime dependencies. Rollup and happy-dom are development dependencies,
pinned to exact versions; the build output contains only the project's own source.

## Checks

Run these before opening a pull request; all of them must pass:

```sh
npm ci
npm test
npm audit
npm run build
node --check dist/hestia-community.js
```

The tests run with `node --test`. DOM tests use happy-dom, pinned to the exact version in
`package.json`.

## Pull requests

- One issue per pull request. If an issue is too large, split it and finish the smallest
  useful part.
- Branch from `main` and name the branch `agent/<issue-number>-<short-slug>`.
- The pull request description must say what changed and why, how you tested it with the
  commands you ran and their results, and anything you could not verify (for example a
  particular browser or a live Home Assistant instance).
- Add or update tests for every behaviour change.
- `docs/validation.md` records what was actually verified. Never mark something as verified
  because it should work.
- Do not merge your own pull request, tag a release or change repository settings.

## Code style

- Modern JavaScript with no framework, no TypeScript build step and no runtime
  dependencies. Use private class fields (`#field`) for internal state.
- Build DOM nodes with `document.createElement` and `textContent`. Never put entity names,
  states or user input into `innerHTML`.
- The card must survive missing entities, missing areas, an empty configuration and Home
  Assistant restarts without throwing.
- Prefer Home Assistant's own helpers and elements (`hass.formatEntityState`, `ha-icon`,
  `ha-card`, the `hass-more-info` event) over custom reimplementations.
- Use Home Assistant theme variables (`--primary-text-color`, `--card-background-color` and
  so on) so the card follows the user's theme in light and dark mode.
- Every user-facing string goes through `localize()` in `src/localize.js` and lives in
  `src/translations/en.json` and `src/translations/el.json`. English is the source language.
- Development dependencies need a clear reason, must be MIT, BSD, ISC or Apache-2.0
  licensed, and must be pinned to an exact version.

## Synthetic data only

Every example, fixture, screenshot and test uses invented entities such as
`light.example_lamp` and `sensor.example_temperature`, and invented areas such as
`Sample room`. Never add real household entity IDs, names of real people, addresses, IP
addresses, hostnames, tokens or floor plans. Bug reports ask contributors to remove that
data as well.

## Security

Do not report a security issue in a public issue. See [SECURITY.md](SECURITY.md).

## Releases

Releases are automatic and are published from version tags. The release process is
described in the Releases section of [AGENTS.md](AGENTS.md); contributors do not create
tags or releases.
