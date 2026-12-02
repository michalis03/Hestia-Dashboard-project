# Home Assistant Marketplace packaging

This page records what the Home Assistant Marketplace does with this repository, what the repository already provides for it, and what has not been verified. It was written on 2026-12-02 from the Marketplace documentation:

- [Get into the catalog](https://contributors.home-assistant.io/marketplace/guides/catalog/)
- [Publish a dashboard card or plugin](https://contributors.home-assistant.io/marketplace/guides/dashboard/)
- [Repository structure](https://contributors.home-assistant.io/marketplace/reference/repository-structure/)
- [Validation checks](https://contributors.home-assistant.io/marketplace/reference/validation/)
- [Leave part of your README out of the Marketplace](https://contributors.home-assistant.io/blog/2026/11/25/leave-readme-sections-out-of-the-marketplace/)

## Category

A Lovelace card is category `plugin` in the catalog, in `hacs.json` and in the HACS action. The Marketplace shows that category as **Dashboard**. They are the same thing.

## What the Marketplace does on install

When a user installs this repository, the Marketplace:

1. Reads `hacs.json`. Because it sets `filename` to `hestia-community.js`, the Marketplace looks for that file in the latest GitHub release first, then in the root of the repository and in `dist/`.
2. Downloads that file, and any other files next to it, into `www/community/Hestia-Dashboard-project/` in the Home Assistant configuration folder. The folder is named after the repository, without the owner.
3. Adds a dashboard resource of type `module` at `/local/community/Hestia-Dashboard-project/hestia-community.js?v=<id>-<version>`. The version changes on every update so the browser loads the new file instead of a cached copy.
4. Asks the user to reload the browser, which loads the module and registers `custom:hestia-community`.

Two cases are different:

- When the user manages resources in YAML, the Marketplace cannot add the resource. The install dialog shows the user what to add.
- When the module is already loaded through `extra_module_url` in the frontend configuration, the Marketplace adds no resource, so the module is not loaded twice.

On uninstall the Marketplace removes the files and the resource.

## What a user sees

- A repository page in the Marketplace with the GitHub description, the README and an install button. The button installs the latest release.
- An install dialog, then the card in the **Add card** picker after the browser reload.
- An **Uninstall** action that removes both the files and the resource.

Sections of the README between `<!-- ha-marketplace:exclude-start -->` and `<!-- ha-marketplace:exclude-end -->` are left out of the Marketplace page, because the page already has an install button. Home Assistant 2026.12 and later honour the markers; older versions show the whole README.

## What the repository already provides

- `hacs.json` has `name`, `filename: hestia-community.js`, `render_readme: true` and `homeassistant: 2026.11.0`.
- A full GitHub release exists: `v0.1.0`, with `hestia-community.js` attached as a release asset. A tag alone would not be enough.
- The HACS action runs in CI with `category: plugin` and no `ignore` list, and it is blocking. This is the same validation that the catalog review runs.
- The README contains an image, `docs/screenshot.svg`, a synthetic preview with invented rooms and entities. Dashboard plugins must have images in the README. The HACS action's `images` check is part of the blocking validation, and its runs pass with a README that references this image.
- The repository has a description, topics and issues enabled, which the catalog requires. These are repository settings, not files.
- The README's top badge opens this repository in the user's own Home Assistant, so the card can be installed before the catalog review finishes. It uses the documented `marketplace_repository` My link with `owner`, `repository` and `category=plugin`. Home Assistant before 2026.11 uses the older `hacs_repository` link with the same parameters.
- The badge and the manual installation steps are between the exclusion markers, so the Marketplace page shows the install button instead of duplicating the instructions.

No `hacs.json` change was needed for any of this.

## What is not verified

- No install through a My link, through the Marketplace, or through HACS before 2026.11 has been tried in a live Home Assistant instance. The folder name, the resource URL and the version suffix above come from the Marketplace documentation, not from an observed install.
- The README exclusion markers have not been seen in Marketplace, because they need Home Assistant 2026.12 or later.
- Whether the Marketplace page renders the README's relative screenshot link has not been seen. A frontend fix for relative README paths is recent.
- Upgrading an installed copy to a later release has not been tried.
- The catalog's automated review has not run, because the repository has not been submitted to the catalog.

## The catalog submission is a separate maintainer step

Being installable from a link needs no catalog entry. To appear in the catalog, and so in the Marketplace without a link, the repository has to be added to the `plugin` file in `hacs/default` with a pull request opened from the maintainer's own GitHub account. That submission is tracked separately in [issue #49](https://github.com/michalis03/Hestia-Dashboard-project/issues/49) and is not part of this repository's packaging work. New additions take months to review; the link in the README works in the meantime.
