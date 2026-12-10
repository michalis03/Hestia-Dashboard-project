# Hestia Community Edition

Hestia is a Home Assistant dashboard app in a single card: the day at a glance, the house as a drawn plan, the climate, the music and the system, all in one card on an ordinary Lovelace dashboard.

It is one custom card, `custom:hestia-community`, added to a panel view and given the whole screen. It has no runtime dependencies, makes no external requests unless you turn on web fonts, and stores everything in your own dashboard configuration.

<!-- ha-marketplace:exclude-start -->
[![Open your Home Assistant instance and open a repository in the Marketplace.](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=michalis03&repository=Hestia-Dashboard-project&category=plugin)

*This repository is not in the Marketplace catalog yet. The link adds it to your own Home Assistant as a custom repository, so you can install the card today.*
<!-- ha-marketplace:exclude-end -->

![Synthetic preview of the Hestia app](docs/screenshot.svg)

*Synthetic preview: invented rooms, entities and values, drawn for documentation — not a screenshot of a live Home Assistant installation.*

## What it is

Hestia turns a Home Assistant dashboard into an app: a rail on the left, a header across the top, and five tabs that switch inside the same card.

**The rail** carries Home, House, Climate, Music and System, plus a button for Assist. It folds into a compact bar on a phone. Keyboard users can move between tabs with the arrow keys, Home and End.

**The header** shows the time, the weather and the inside temperature, and a button that opens Assist. On the Home tab the greeting and date belong to the Home hero instead, so each appears once.

**Home** is today: a hero with your greeting, the date and the weather, a "Needs you" list built from what your home reports — low batteries, unavailable devices, open doors, pending updates and lost connections, grouped by device — moods you have chosen yourself, your shopping list, and optional spoken announcements. An optional timeline shows today's logbook events.

**House** is the drawn plan: walls, room names, the temperature and humidity in each room, and a marker for every device. Tap a light to switch it; hold it for brightness and colour; tap a room to open it. A status strip summarises the house. If you have not drawn a plan yet, Hestia generates a simple grid from your rooms so it works out of the box, and the plan editor lets you draw rooms and walls, place devices, doors and fixtures, and undo while you work. The room panel lists a room's lights, climate, temperature, humidity, motion and door entities.

**Climate** shows your climate entities with their current and target temperature, HVAC mode, plus and minus controls within the entity's own limits, and plain advice about how the room feels.

**Music** controls one player you choose: what is playing, play/pause, previous and next, volume within the entity's limits, and source selection where the player supports it.

**System** lists your automations with their next-run and last-triggered times, read from the automation configuration where Home Assistant exposes it, with an honest dash when a time is unknown. `update.*` entities always appear; backups and network status appear only when matching entities are discovered.

**Themes** come in eight: Follow the sky, Match device, Daylight, Dusk, Midnight, Aegean, Olive grove and Graphite. Follow the sky blends day, dusk and night from the real sun. The default look is warm paper and terracotta.

**Ambient mode** turns the card into a dimmed, full-screen clock, date and weather for a wall tablet after an idle period, and wakes on touch. It is on automatically only for a coarse-pointer screen at least 1024 px wide, can be forced on or off in the configuration, and is suppressed while a configured "house empty" entity says the house is empty.

**The setup wizard** appears on a fresh card: choose rooms, choose devices, name and order the rooms, then apply the setup. An administrator's **Apply to this card** saves straight to the dashboard; otherwise the card editor's Save stores it.

This README describes the app on `main`. The latest published release may be older while a release is being prepared.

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
| `hestia` | object | yes | — | The Hestia configuration. When it is omitted on a fresh card, the first-run setup wizard appears instead. |
| `timeline` | boolean | no | `false` | Show the optional "Today" timeline of logbook events on the Home tab. |
| `floorplan` | object | no | none | Show an optional floor plan under the House tab. See the floor plan object below. |
| `theme` | string | no | none | Legacy alias for the `hestia.theme` value `sky`. Prefer `hestia.theme`. |

### `hestia` object

Every app field below is optional. When a field is absent, its feature is off: the module stays hidden, no service is called and no entity is read.

| Field | Type | Default behaviour when absent | Description |
| --- | --- | --- | --- |
| `version` | number | — (required) | Schema version. Accepts `1`, `2` or `3`. Versions 1 and 2 are migrated to version 3 in memory. |
| `rooms` | array | — (required) | The rooms to show. May be an empty list. |
| `theme` | string | `daylight` | One of `sky`, `device`, `daylight`, `dusk`, `midnight`, `aegean`, `olive` or `graphite`. `sky` follows the sun, `device` follows the browser's light or dark preference, and the rest are fixed palettes. |
| `webFonts` | boolean | `false` | Load the optional Fraunces and Figtree web fonts from Google Fonts. With `false`, the card makes no external requests. |
| `weather` | string | weather chip hidden | A `weather.` entity used by the header, the Home hero and ambient mode. |
| `shoppingList` | string | shopping section hidden | A `todo.` entity for the Home shopping list. |
| `mediaPlayer` | string | Music tab explains nothing is set up | The one `media_player.` entity the Music tab controls. |
| `announcements` | object | announcements section hidden | Spoken announcements: see the announcements object below. |
| `moods` | array | no mood buttons | Home mood buttons: see the mood object below. |
| `watchList` | array of strings | every discovered problem is listed | Entity IDs that the Home "Needs you" list is restricted to. |
| `houseEmpty` | string | ambient suppression not consulted | An entity whose state `on` means the house is empty; ambient mode is suppressed while it says so. |
| `presence` | object | the Home Assistant user name | Maps a Home Assistant user to a `person.` entity so the greeting and hero use the person's name: see the presence object below. |
| `plan` | object | a generated grid plan | The drawn House plan: see the plan object below. A drawn plan is never replaced by the generated one. |
| `ambient` | object | mode `auto`, idle period `120` seconds | Ambient mode: see the ambient object below. |

### Room object

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `id` | string | yes | Unique room ID matching `^[a-z][a-z0-9_-]{0,99}$`, for example `sample-room`. |
| `label` | string | yes | Display name for the room, 1 to 100 characters, for example `Sample room`. |
| `entities` | array of strings | yes | Entity IDs in the form `domain.object_id`. Each entity may appear in only one room. May be an empty list. |
| `icon` | string | no | Optional room icon such as `mdi:sofa`. Lowercase letters, digits and hyphens only. |

### Announcements object

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `target` | string | yes | The notification target, for example a `notify.` service name. |
| `phrases` | array of strings | no | Up to 20 short phrases, each at most 200 characters, shown as buttons on Home. Clicking one sends it through the target. |

### Mood object

Each entry in `moods` needs a name, an `mdi:` icon, a colour such as `#a33d12`, and either a `service` (for example `light.turn_on`) or a `script` (for example `script.example_evening`) — never both. `confirm: true` asks with the browser's confirmation dialog before running it.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `name` | string | yes | Button label, 1 to 100 characters. |
| `icon` | string | yes | An `mdi:` icon. |
| `colour` | string | yes | A six-digit hex colour such as `#a33d12`. |
| `service` | string | one of the two | A service to call, in `domain.action` form. |
| `script` | string | one of the two | A `script.` entity to turn on. |
| `confirm` | boolean | no | Ask before running; defaults to `false`. |

### Presence object

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `person` | string | yes | A `person.` entity. |
| `user` | string | yes | The Home Assistant user name to map it to. |

When the signed-in user matches `user`, the greeting and Home hero use the person's friendly name while the person entity is available; otherwise they fall back to the user name.

### Plan object

The plan is drawn in a 0–100 coordinate box. Points are `[x, y]` percentages.

| Field | Type | Contents |
| --- | --- | --- |
| `rooms` | array | `{ room, points }` where `room` is a configured room ID and `points` is a polygon of at least three `[x, y]` points. |
| `walls` | array | `{ points }` with exactly two `[x, y]` points. |
| `devices` | array | `{ entity, x, y }` for a device marker. |
| `doors` | array | `{ x, y }` for a door marker. |
| `fixtures` | array | `{ kind, x, y }` for a labelled fixture. |

### Ambient object

| Field | Type | Default | Description |
| --- | --- | --- | --- |
| `mode` | string | `auto` | `auto` turns ambient mode on only for a coarse-pointer screen at least 1024 px wide; `on` and `off` force it. |
| `idleSeconds` | number | `120` | Whole seconds from 5 to 3600 before the dimmed view appears. Any pointer or key input restarts the timer. |

### Floor plan object

The floor plan is a card-level option, not part of the `hestia` object. Both fields are optional, but a floor plan with no room areas is not shown.

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `image` | string | no | Path of an image you have uploaded to Home Assistant's `www` folder, for example `/local/floorplan.png`. It must start with `/local/` and may not contain `..`, whitespace, control characters or percent-encoding. |
| `rooms` | object | no | Room areas keyed by the room ID from `hestia.rooms`. Every key must match a configured room. |

Each room area has four percentage values relative to the plan, so it scales with the card width:

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `x` | number | yes | Distance of the left edge from the left side of the plan, 0 to 100. |
| `y` | number | yes | Distance of the top edge from the top of the plan, 0 to 100. |
| `width` | number | yes | Area width, greater than 0 and at most 100. `x` plus `width` must not exceed 100. |
| `height` | number | yes | Area height, greater than 0 and at most 100. `y` plus `height` must not exceed 100. |

Clicking an area opens more-info for the room's first light, or its first entity when the room has no light. The card editor can set the image and place room areas by clicking the preview.

### Example

The example below is written as JSON, which is also valid YAML, so it can be pasted into the dashboard's code editor. Tests validate this exact block against the schema so the documentation cannot drift. Entity IDs, room names and values are invented.

```json
{
  "type": "custom:hestia-community",
  "timeline": true,
  "hestia": {
    "version": 3,
    "rooms": [
      {
        "id": "sample-room",
        "label": "Sample room",
        "icon": "mdi:sofa",
        "entities": [
          "light.example_lamp",
          "sensor.example_temperature",
          "binary_sensor.example_door"
        ]
      },
      {
        "id": "sample-kitchen",
        "label": "Sample kitchen",
        "icon": "mdi:silverware-fork-knife",
        "entities": [
          "light.example_ceiling",
          "switch.example_kettle"
        ]
      }
    ],
    "theme": "daylight",
    "webFonts": false,
    "weather": "weather.example_home",
    "shoppingList": "todo.example_shopping",
    "mediaPlayer": "media_player.example_speaker",
    "announcements": {
      "target": "notify.example_phone",
      "phrases": ["Dinner is ready"]
    },
    "moods": [
      {
        "name": "Reading",
        "icon": "mdi:book-open",
        "colour": "#a33d12",
        "service": "light.turn_on",
        "confirm": true
      },
      {
        "name": "Evening",
        "icon": "mdi:weather-sunset",
        "colour": "#5f5144",
        "script": "script.example_evening"
      }
    ],
    "watchList": ["sensor.example_battery", "binary_sensor.example_door"],
    "houseEmpty": "input_boolean.example_house_empty",
    "presence": { "person": "person.example_mike", "user": "Sample user" },
    "ambient": { "mode": "auto", "idleSeconds": 120 },
    "plan": {
      "rooms": [
        { "room": "sample-room", "points": [[10, 20], [45, 20], [45, 60], [10, 60]] },
        { "room": "sample-kitchen", "points": [[50, 20], [85, 20], [85, 60], [50, 60]] }
      ],
      "walls": [{ "points": [[5, 15], [90, 15]] }],
      "devices": [{ "entity": "light.example_lamp", "x": 25, "y": 40 }],
      "doors": [{ "x": 45, "y": 30 }],
      "fixtures": [{ "kind": "Sofa", "x": 20, "y": 50 }]
    }
  },
  "floorplan": {
    "image": "/local/floorplan.png",
    "rooms": {
      "sample-room": { "x": 10, "y": 20, "width": 30, "height": 25 },
      "sample-kitchen": { "x": 45, "y": 20, "width": 30, "height": 25 }
    }
  }
}
```

Use your own entities from **Settings → Devices & services → Entities**.

### Migrating from version 1 or 2

Versions 1 and 2 contain only `version` and `rooms`. The card reads them as version 3 in memory with the same rooms, icons and entity lists, so an existing dashboard keeps working unchanged. To use any app field, set `version: 3`; saving from the card editor writes a version 3 configuration.

## Privacy

Hestia runs entirely inside your Home Assistant frontend. It has no telemetry, makes no external requests with the default settings, and reads only the entities you configure. Rooms, moods, phrases, the plan and the theme are stored in the dashboard configuration you save. The only optional external request is the Google Fonts stylesheet when `webFonts` is `true`. A floor-plan image is served from your own Home Assistant `/local/` folder.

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

### The greeting or the date appears twice on Home

Update the card to a release that contains the Home header fix. Older builds drew the greeting, date and Assist both in the header and in the Home hero; current builds keep the hero's greeting and date and the single Assist in the rail.

## Reporting a bug

Use the GitHub issue forms:

- [Report a bug](https://github.com/michalis03/Hestia-Dashboard-project/issues/new?template=bug_report.yml)
- [Request a feature](https://github.com/michalis03/Hestia-Dashboard-project/issues/new?template=feature_request.yml)

The bug form asks for your Home Assistant version, Hestia version, browser and card configuration. Remove personal data first: replace real entity IDs, room names and addresses with examples such as `light.example_lamp` and `Sample room`, and never paste tokens or passwords. For a security issue, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Development

Developer setup, tests and pull request rules are in [CONTRIBUTING.md](CONTRIBUTING.md). What has and has not been verified is in [validation and publication status](docs/validation.md). The plan for the app is in [the roadmap](docs/roadmap.md).

## License

[MIT](LICENSE)
