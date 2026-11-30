import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assertTagMatchesVersion, extractReleaseNotes, versionFromTag } from '../scripts/release-info.js';

const changelog = [
  '# Changelog',
  '',
  '## [Unreleased]',
  '',
  '### Added',
  '',
  '- Unreleased work.',
  '',
  '## [1.2.3] - 2026-01-01',
  '',
  '### Added',
  '',
  '- First release.',
  '',
  '## [1.2.2] - 2025-12-01',
  '',
  '- Older release.',
  '',
].join('\n');

test('reads the version from a release tag', () => {
  assert.equal(versionFromTag('v1.2.3'), '1.2.3');
  assert.throws(() => versionFromTag('1.2.3'), /not a release tag/);
  assert.throws(() => versionFromTag('v1.2'), /not a release tag/);
  assert.throws(() => versionFromTag('v1.2.3-rc.1'), /not a release tag/);
});

test('accepts only the tag for the packaged version', () => {
  assert.doesNotThrow(() => assertTagMatchesVersion('v1.2.3', '1.2.3'));
  assert.throws(() => assertTagMatchesVersion('v1.2.4', '1.2.3'), /does not match/);
});

test('extracts the release notes for one version', () => {
  assert.equal(extractReleaseNotes(changelog, '1.2.3'), '### Added\n\n- First release.\n');
  assert.equal(extractReleaseNotes(changelog, '1.2.2'), '- Older release.\n');
  assert.throws(() => extractReleaseNotes(changelog, '9.9.9'), /has no "## \[9\.9\.9\]" section/);
  assert.throws(() => extractReleaseNotes('## [1.0.0]\n\n## [0.9.0]\n', '1.0.0'), /is empty/);
});
