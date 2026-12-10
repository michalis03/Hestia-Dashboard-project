# Hestia Community Edition

Hestia is a Home Assistant dashboard app in a single card: the day at a glance, the house as a drawn plan, the climate, the music and the system, all in one card on an ordinary Lovelace dashboard.

The current release is a smaller thing than that: a room-list card that groups your devices by room and shows their state. The full app is the destination, and this README describes it while the milestones land. If you install today, you get the room card described under [What works today](#what-works-today).

<!-- ha-marketplace:exclude-start -->
[![Open your Home Assistant instance and open a repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=michalis03&repository=Hestia-Dashboard-project&category=plugin)

*This repository is not in the Marketplace catalog yet. The link adds it to your own Home Assistant as a custom repository, so you can install the card today.*
<!-- ha-marketplace:exclude-end -->

![Synthetic preview of the Hestia card](docs/screenshot.svg)

*Synthetic preview with sample data only — not a screenshot of a live Home Assistant instance.*

## What it is

Hestia turns a Home Assistant dashboard into an app. It is one card, added to a panel view and given the whole screen, with a rail on the left and a header across the top.

**The rail** carries Home, House, Climate, Music and System, plus a button for Assist. It folds into a compact bar on a phone. An Auto button returns with ambient mode (#84).

**The header** greets you with your Home Assistant user name, shows a large clock and the date, a weather chip that also reports the temperature inside, and a button that opens Assist.

**Home** is today: a timeline of what happened, a block that frames the day, a "Needs you" list built from what your home actually reports — low batteries, unavailable devices, open doors — moods you have chosen yourself, your shopping list, and optional spoken announcements.

**House** is the drawn plan: walls, room names, the temperature and humidity in each room, and a marker for every device. Tap a light to switch it; hold it for brightness and colour; tap a room to open it. A status strip summarises the house. If you have not drawn a plan yet, Hestia builds a simple one from your areas so it works out of the box, and the editor lets you draw rooms and walls and place devices yourself.

**Climate** shows your climate entities with their controls and plain advice about how the room feels. **Music** controls one player you choose. **System** lists your automations with their next run times, along with backups, updates and network status wherever those entities exist.

**Themes** come in eight: Follow the sky, Match device, Daylight, Dusk, Midnight, Aegean, Olive grove and Graphite. Follow the sky blends day, dusk and night from the real sun, the way the reference app does. The default look is warm paper and terracotta.

Nothing in Hestia is tied to one home. Rooms come from your Home Assistant areas, entities from discovery, and the plan, moods, phrases and choices from your own configuration. With the web-font setting off — which is the default — the card makes no external requests at all.

## What works today

The released versions are the room-list card. Added to a dashboard, it shows one section per room with:

- the entity name, icon and formatted state, with units where Home Assistant provides them;
- a quick toggle for lights, switches, fans and input booleans;
- target-temperature controls for climate entities;
- summary chips for lights that are on, temperature, humidity and open doors or windows;
- an optional "Today" timeline of logbook events for the configured entities;
- an optional floor plan that places room areas on an image you upload, with each area glowing while a light in that room is on;
- an optional sun-following theme that warms the colours by day, shifts to dusk tones around sunset and uses a deep night palette after dark.

Tapping a row opens Home Assistant's normal more-info dialog. The card has no runtime dependencies and is distributed as a single JavaScript file, `dist/hestia-community.js`.

Existing installations upgrade in place: the card type stays `custom:hestia-community`, and configurations written for the room card are migrated automatically when the app arrives.

## Requirements

- Home Assistant with a Lovelace dashboard.
- A modern browser.
- Administrator access to add a dashboard resource. The card itself works for any user who can see the dashboard.
- For the full app, a panel view that gives the card the screen.

## Installation

The Marketplace installs the card from the button on this repository's page. [Marketplace packaging](docs/marketplace.md) explains what it downloads, where the file goes and what it removes on uninstall.

<!-- ha-marketplace:exclude-start -->
On GitHub, the badge above opens this repository in your own Home Assistant. When the Marketplace does not know the repository yet, it offers to add it as a custom repository; HACS before Home Assistant 2026.11 does the same. You can also install the card by hand.

### HACS as a custom repository

HACS does not include Hestia Community Edition by default, so add it as a custom repository:

1. Open **HACS** in Home Assistant.
2. Open the menu (three dots) and choose **Custom repositories**.
3. Enter `https://github.com/michalis03/Hestia-Dashboard-project` as the repository and choose **Lovelace** (or **Dashboard**) as the category, then add it.
4. Search HACS for **Hestia Community Edition** and download it.
5. Make sure HACS added the dashboard resource. It should point at `/hacsfiles/Hestia-Dashboard-project/hestia-community.js` with the type **JavaScript Module**. If it did not, add that resource by hand (see below).
6. Reload the dashboard in your browser.

### Manual installation

1. Download `hestia-community.js` from the latest [GitHub release](https://github.com/michalis03/Hestia-Dashboard-project/releases).
2. Copy the file into your Home Assistant configuration folder, for example `config/www/hestia-community.js` (create the `www` folder if it does not exist).
3. In Home Assistant, open **Settings → Dashboards**, open the menu (three dots) and choose **Resources**.
4. Add a resource with the URL `/local/hestia-community.js` and the type **JavaScript Module**.
5. Reload the dashboard in your browser.
<!-- ha-marketplace:exclude-end -->

### Add the card

1. Open a dashboard, choose **Edit dashboard**, then **Add card**.
2. Search for **Hestia Community Edition** and add it.
3. On a fresh card the setup wizard appears. Choose the rooms, choose the devices, then name and order the rooms. Pressing **Apply to this card** saves the setup straight to the dashboard for an administrator, and in the card editor for everyone else. You can also open the code editor and paste a configuration from the reference below.

## Configuration reference

The `hestia` schema below is written from `src/config.js`; the card-level options are read by the card itself. Unknown fields, duplicate room IDs and duplicate entity IDs are rejected, and the card editor reports the validation error.

### Card options

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `type` | string | yes | — | Must be `custom:hestia-community`. |
| `hestia` | object | yes | — | The Hestia configuration. When it is omitted on a fresh card, the first-run onboarding wizard appears instead. |
| `timeline` | boolean | no | `false` | Show the optional "Today" timeline under the rooms. |
| `floorplan` | object | no | none | Show the optional floor plan under the rooms. See the floor plan object below. |
| `theme` | string | no | none | Legacy alias for the `hestia.theme` value `sky`. Prefer `hestia.theme`. |

### `hestia` object

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `version` | number | yes | — | Schema version. Accepts `1`, `2` or `3`. Versions 1 and 2 are migrated to version 3 in memory. |
| `rooms` | array | yes | — | The rooms to show. May be an empty list. |
| `theme` | string | no | `daylight` | One of `sky`, `device`, `daylight`, `dusk`, `midnight`, `aegean`, `olive` or `graphite`. `sky` follows the sun, `device` follows the browser's light or dark preference, and the rest are fixed palettes. |
| `ambient` | object | no | none | Show a dimmed, full-screen clock after an idle period. `mode` is `auto` (only a coarse pointer on a screen at least 1024 px wide), `on` or `off`; `idleSeconds` is a whole number from 5 to 3600, default `120`. |

### Room object

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | — | Unique room ID matching `^[a-z][a-z0-9_-]{0,99}$`, for example `sample-room`. |
| `label` | string | yes | — | Display name for the room, 1 to 100 characters, for example `Sample room`. |
| `entities` | array of strings | yes | — | Entity IDs in the form `domain.object_id`. Each entity may appear in only one room. May be an empty list. |
| `icon` | string | no | none | Optional room icon such as `mdi:sofa`. Lowercase letters, digits and hyphens only. |

### Floor plan object

The floor plan is a card-level option, not part of the `hestia` object. Both fields are optional, but a floor plan with no room areas is not shown.

| Field | Type | Required | Default | Description |
| --- | --- | --- | --- | --- |
| `image` | string | no | none | Path of an image you have uploaded to Home Assistant's `www` folder, for example `/local/floorplan.png`. It must start with `/local/` and may not contain `..`, whitespace, control characters or percent-encoding. |
| `rooms` | object | no | `{}` | Room areas keyed by the room ID from `hestia.rooms`. Every key must match a configured room. |

Each room area has four percentage values relative to the plan, so it scales with the card width:

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `x` | number | yes | Distance of the left edge from the left side of the plan, 0 to 100. |
| `y` | number | yes | Distance of the top edge from the top of the plan, 0 to 100. |
| `width` | number | yes | Area width, greater than 0 and at most 100. `x` plus `width` must not exceed 100. |
| `height` | number | yes | Area height, greater than 0 and at most 100. `y` plus `height` must not exceed 100. |

Clicking an area opens more-info for the room's first light, or its first entity when the room has no light. The graphical editor can set the image and place room areas by clicking the preview.

Schema version 3, which the app will use, is documented here as each milestone lands. Until then this reference describes what is shipping.

### Example

```yaml
type: custom:hestia-community
timeline: false
hestia:
  version: 2
  rooms:
    - id: sample-room
      label: Sample room
      entities:
        - light.example_lamp
        - sensor.example_temperature
        - binary_sensor.example_door
    - id: sample-kitchen
      label: Sample kitchen
      icon: mdi:silverware-fork-knife
      entities:
        - light.example_ceiling
        - switch.example_kettle
floorplan:
  image: /local/floorplan.png
  rooms:
    sample-room: { x: 10, y: 20, width: 30, height: 25 }
    sample-kitchen: { x: 45, y: 20, width: 30, height: 25 }
```

Entity IDs, room names and values in this README are invented examples. Use your own entities from **Settings → Devices & services → Entities**.

## Troubleshooting

### The card does not change after an update

Browsers cache dashboard resources. Do a hard refresh: `Ctrl`+`Shift`+`R` on Windows and Linux, or `Cmd`+`Shift`+`R` on macOS. If the old version is still served, open **Settings → Dashboards → Resources**, check the resource URL, and reload the page.

### "Custom element doesn't exist: hestia-community"

The resource is missing, or it is registered with the wrong URL or type.

- Open **Settings → Dashboards → Resources** and check that the resource is `/hacsfiles/Hestia-Dashboard-project/hestia-community.js` (HACS) or `/local/hestia-community.js` (manual).
- The type must be **JavaScript Module**.
- For a manual install, confirm that the file is at `config/www/hestia-community.js` and that `www` is Home Assistant's `www` folder.
- Check the browser console (**F12 → Console**) for a 404 or a JavaScript error, then hard refresh.

### The card is not in the "Add card" picker

The module did not load. Check the resource as above and hard refresh. If the console shows a 404, the file name or folder is wrong.

### The card says "No rooms configured"

The card is installed but has no rooms yet. Open the card editor and apply the setup there, or paste a configuration from the reference above. On a brand-new card with no `hestia` key, the setup wizard appears inside the card instead: an administrator can press **Apply to this card** and the card writes the configuration back to the dashboard, and pressing it in the card editor fires the usual `config-changed` event so the edit dialog's **Save** stores it.

Two cases still fall back to the editor instructions: a dashboard in YAML mode has no stored configuration to write into, and a direct save only happens when the current view contains exactly one Hestia card without a configuration. Use the card editor in those cases.

### A row says "Missing entity"

The entity ID in the configuration is not present in Home Assistant, for example because it was renamed or removed. Correct the ID in the card configuration, or remove it from the room.

### A configuration error is shown

The card rejected the configuration. Compare it with the [configuration reference](#configuration-reference); unknown fields are rejected, and room and entity IDs must be unique.

## Reporting a bug

Use the GitHub issue forms:

- [Report a bug](https://github.com/michalis03/Hestia-Dashboard-project/issues/new?template=bug_report.yml)
- [Request a feature](https://github.com/michalis03/Hestia-Dashboard-project/issues/new?template=feature_request.yml)

The bug form asks for your Home Assistant version, Hestia version, browser and card configuration. Remove personal data first: replace real entity IDs, room names and addresses with examples such as `light.example_lamp` and `Sample room`, and never paste tokens or passwords. For a security issue, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Development

Developer setup, tests and pull request rules are in [CONTRIBUTING.md](CONTRIBUTING.md). What has and has not been verified is in [validation and publication status](docs/validation.md). The plan for the app is in [the roadmap](docs/roadmap.md).

## License

[MIT](LICENSE)
