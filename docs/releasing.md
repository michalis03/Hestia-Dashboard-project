# Releasing Hestia Community Edition

Releases are published by the `Release Hestia` workflow. Its file,
`.github/workflows/release.yml`, is committed to the repository by the maintainer. It runs
only when a tag matching `v*.*.*` is pushed, so a release is two things: a merged release
preparation pull request and one final tag.

## Before tagging

1. Every issue in the milestone is closed and `main` has green CI.
2. The release preparation pull request is merged. It must:
   - set `version` in `package.json` to the version being released, without a leading `v`;
   - move the changes from `## [Unreleased]` in `CHANGELOG.md` into a new
     `## [<version>] - <YYYY-MM-DD>` section, keeping the
     [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format.
3. `docs/validation.md` lists only what was actually verified.

Only final versions are supported: `v1.2.3`, not `v1.2.3-rc.1`. The workflow fails when the tag
does not match the `version` in `package.json`.

## Creating the tag

Only the maintainer and the Release Manager create tags. The Release Manager creates the tag on
the merge commit of the release preparation pull request. If the available tools cannot create
tags, the Release Manager reports one action for the maintainer, who runs:

```sh
git checkout main
git pull
git tag v0.1.0
git push origin v0.1.0
```

Pushing the tag starts the release workflow. Nothing is published until its checks pass.

## What the workflow does

1. Runs the same checks as CI: `npm ci`, `npm test`, `npm audit`, `npm run build`,
   `node --check dist/hestia-community.js` and the bundle check that uses the `filename` from
   `hacs.json`.
2. Fails unless the tag equals `v` followed by the `version` in `package.json`.
3. Extracts the `## [<version>]` section from `CHANGELOG.md`.
4. Publishes a GitHub release named after the tag, with that section as the notes and
   `dist/hestia-community.js` attached. HACS downloads the attached file.

The workflow is the only one with `permissions: contents: write`.

## After the release

- Check the release page: the notes come from `CHANGELOG.md` and the `hestia-community.js`
  asset is attached.
- If the asset is missing, delete the release and the tag, open a bug issue and report it.
- If the workflow fails, no release is published. Fix the cause and create the tag again:
  `git push --delete origin v0.1.0` after `git tag -d v0.1.0`, then push the corrected tag.
  If the released version is already public, publish a new patch version instead.
- Never publish a release whose commit has failing CI.

## If the workflow cannot run

Run the same steps locally from the tagged commit, then create the release by hand with the
GitHub CLI and the extracted notes:

```sh
npm ci && npm test && npm audit && npm run build
node --check dist/hestia-community.js
node scripts/release-info.js check-tag v0.1.0
node scripts/release-info.js notes > release-notes.md
gh release create v0.1.0 dist/hestia-community.js#hestia-community.js \
  --title v0.1.0 --notes-file release-notes.md
```

The workflow and `node scripts/release-info.js` share the same tag and notes logic, so a manual
release is identical to an automatic one.
