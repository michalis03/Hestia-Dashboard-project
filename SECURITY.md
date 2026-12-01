# Security policy

## Supported versions

The project is pre-1.0. Only the latest published release is supported. There are no
stable releases yet, so a fix may ship in the next release rather than as a patch.

## Reporting a vulnerability

Please report security problems privately. Use GitHub's private vulnerability reporting:
open the **Security** tab of the repository and choose **Report a vulnerability**. That
report is visible only to the maintainers.

Do not open a public issue, pull request or discussion for a security problem, and do not
include secrets in any message.

## What to include

- a description of the problem and its impact;
- the steps or a minimal example that reproduces it;
- the Hestia version and the Home Assistant version;
- the browser, if the problem is in the browser.

Use synthetic data in any example. Replace real entity IDs, room names, addresses and
tokens before sending.

## If a secret is exposed

If you find a token, password, private key or other secret anywhere in the repository, its
history, an issue or a log, stop and tell the maintainer privately through the Security tab.
Rotate the secret if it belongs to you.

## Scope

This policy covers the card source, its build and the published bundle. Problems in Home
Assistant itself, in HACS, or in third-party integrations are outside its scope; report
those to the project that owns them.
