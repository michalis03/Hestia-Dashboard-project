# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Release workflow: pushing a `v*.*.*` tag runs the same checks as CI, fails unless the tag
  matches the `version` in `package.json`, builds `dist/hestia-community.js` and publishes it
  on a GitHub release with notes taken from this file.
- `docs/releasing.md`, describing the release preparation, tagging and verification steps.
