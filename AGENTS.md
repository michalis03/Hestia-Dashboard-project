# Agent instructions: Hestia Community Edition

These rules apply to every AI agent working in this repository (MyClaw, Claude Code, Codex, OpenClaw or any other). The maintainer is **@michalis03**. A human reviews and merges every change.

## What this project is

Hestia Community Edition is a Home Assistant Lovelace custom card (`custom:hestia-community`) that organises a home's devices by room. It is vanilla JavaScript (ES modules, Web Components, shadow DOM), bundled with Rollup into a single file, `dist/hestia-community.js`, and distributed through HACS and GitHub releases. The goal is a public release that anyone can install, with no setup knowledge beyond Home Assistant itself.

Layout:

- `src/card.js`: the card element (`hestia-community`)
- `src/editor.js`: the graphical card editor (`hestia-community-editor`)
- `src/config.js`: configuration schema and validation (`version: 1`, `rooms[]`)
- `src/discovery.js`: builds rooms from Home Assistant areas, devices and entities
- `tests/`: unit tests run with `node --test`
- `docs/roadmap.md`: the backlog, ordered by milestone
- `docs/validation.md`: what has been verified and what is still pending

## Hard rules

1. **Never push to `main`.** Work on a branch named `agent/<issue-number>-<short-slug>` and open a pull request that says `Closes #<issue>`. Do not merge your own pull requests.
2. **One issue per pull request.** Keep pull requests small. If a task grows, stop, open a follow-up issue and finish the smallest useful part.
3. **Synthetic data only.** Every example, fixture, screenshot and test uses invented entities such as `light.example_lamp`, `sensor.example_temperature` and areas such as `Sample room`. Never add real household entity IDs, names of real people, addresses, IP addresses, hostnames, tokens or floor plans.
4. **Write new code.** A private implementation of Hestia exists. You have no access to it, and you must not ask for it, reconstruct it or copy code from it. Everything here is written fresh under the MIT license.
5. **No new runtime dependencies.** The bundle has no runtime dependencies. Development dependencies need a clear reason in the pull request, must be MIT, BSD, ISC or Apache-2.0 licensed, and must be pinned to an exact version.
6. **No secrets in the repo, the issues or the logs.** If you find a credential anywhere, stop and tell the maintainer.
7. **Do not change** `LICENSE`, repository settings, branch protection, GitHub Actions permissions or secrets.
8. **Only connect to GitHub and the npm registry.** Do not contact the maintainer's Home Assistant or any other system.

## Before every pull request

Run these with Node.js 22 or newer and make sure all of them pass:

```sh
npm ci
npm test
npm audit
npm run build
node --check dist/hestia-community.js
```

Your pull request description must include:

- what changed and why, in plain language
- how you tested it, with the commands you ran and their results
- anything you could not verify, such as behaviour in a real Home Assistant instance or a particular browser

Update `docs/validation.md` only with things you actually verified. Never mark something as verified because it should work.

## Code style

- Plain modern JavaScript, with no framework and no TypeScript build step. Private class fields (`#field`) for internal state.
- Build DOM nodes with `document.createElement` and `textContent`. Never put entity names, states or user input into `innerHTML`.
- The card must survive missing entities, missing areas, an empty configuration and Home Assistant restarts without throwing.
- Prefer Home Assistant's own helpers and elements (`hass.formatEntityState`, `ha-icon`, `ha-card`, the `hass-more-info` event) over custom reimplementations.
- Styles use Home Assistant theme variables (`--primary-text-color`, `--card-background-color` and so on), so the card follows the user's theme in light and dark mode.
- Every user-facing string goes through the translation helper once it exists (see the roadmap). English is the source language and Greek is the first translation.
- Add or update tests for every behaviour change.

## Working from the backlog

- `docs/roadmap.md` lists the planned work. If an item has no GitHub issue yet, open one with the same title, the body from the roadmap and the milestone label (`v0.1.0`, `v0.2.0` or `v0.3.0`), then tick it in the roadmap as `[issue #N]`.
- Pick the lowest-numbered open issue in the earliest milestone that is not labelled `blocked` or `needs-maintainer` and has no open pull request.
- If something needs a human decision (naming, design, scope, anything touching the license or releases), comment on the issue, add the `needs-maintainer` label and move on to the next issue.

## Releases

Only the maintainer creates tags and releases. An agent may prepare a release pull request that bumps `package.json` and updates `CHANGELOG.md`, but never tags or publishes.
