# Hue Room Cards

<img src="assets/brand/icon.png" width="96" alt="Hue Room Cards project icon">

A set of dashboard cards for Home Assistant, designed around Hue rooms and scenes:

- **Hue room card**: room power, brightness, optional speaker volume, temperature and humidity, and recent scene shortcuts on a background that takes the colors of the room's scene.
- **Hue scene grid**: every scene of a room as a two-row, horizontally scrolling grid of tiles.
- **Hue scene card**: a single scene tile.
- **Hue light scroll**: a two-row scrolling container for ordinary Lovelace cards.

The cards work with Home Assistant's built-in Philips Hue integration. No bridge credentials or extra connections are needed. The optional [Hue Scene Palette](https://github.com/johnhaxx/hue-scene-palette) companion integration adds real scene colors, live playback status, and explicit static recall.

> **Status:** pre-release; no public release yet. The reviewed build is running on a private preview dashboard with a Hue Bridge Pro; live-device verification is ongoing (see [Development](#development)).

This is an independent community project, not affiliated with Philips Hue or Home Assistant.

## Screenshots

Room overview and detailed room controls (actual private preview dashboard; cropped for privacy):

<p>
  <img src="assets/screenshots/room-overview.jpg" width="320" alt="Multiple room cards with different scene colors and power states">
  <img src="assets/screenshots/room-detail.jpg" width="320" alt="Room detail with climate, brightness, speaker volume, dynamic scenes and individual lights">
</p>

### Room card

![Room card with gradient, scene shortcuts, power and brightness](assets/screenshots/room-card.jpg)

### Interactive demo

<img src="assets/screenshots/room-demo.gif" width="360" alt="Scrolling scene and light grids, changing scenes and adjusting brightness">

### Visual configuration

<p>
  <img src="assets/screenshots/visual-editor.jpg" width="320" alt="Card configuration sections and live preview">
  <img src="assets/screenshots/editor-layout.jpg" width="320" alt="Layout and controls settings">
</p>

<details>
<summary>More configuration options</summary>

<img src="assets/screenshots/editor-environment.jpg" width="320" alt="Environmental sensor settings">
<img src="assets/screenshots/editor-scenes.jpg" width="320" alt="Scene discovery and playback settings">
<img src="assets/screenshots/editor-colors-navigation.jpg" width="320" alt="Scene colors and navigation settings">

</details>

## Installation

### Home Assistant Marketplace / HACS (custom repository)

> Installation instructions are for the upcoming public release. The repository is currently in private pre-release testing.

1. Open **Settings → Marketplace** (Home Assistant 2026.11+) or HACS on older versions, and open the custom repositories menu.
2. Add `https://github.com/johnhaxx/hue-room-cards` with the category **Dashboard**.
3. Install **Hue Room Cards**, then reload the browser.

HACS registers the dashboard resource automatically for storage-mode dashboards; for YAML-mode dashboards add the resource as described under Manual.

### Manual

1. Download `hue-room-cards.js` from the latest release.
2. Copy it to `<config>/www/hue-room-cards.js`.
3. Under **Settings → Dashboards → ⋮ → Resources**, add `/local/hue-room-cards.js` as a **JavaScript module**.

### Requirements

- Home Assistant 2026.1 or newer.
- Browsers supporting ES2019 (the bundle is built for that target, so older wall tablets running HA's legacy frontend can load it).

## Visual configuration

Add **Hue room card**, **Hue scene grid** or **Hue scene card** from the dashboard card picker. Each uses Home Assistant's native visual configuration form, with entity selectors, optional control settings, and expandable sections. Dropdowns that are left unset state their default in the helper text.

Room and grid scene discovery supports automatic, manual and disabled modes. The single-scene editor can override its gradient with two hex colors. Advanced per-scene color maps and the nested cards of the scrolling light container are YAML options.

## Room card

```yaml
type: custom:hue-room-card
entity: light.example_room
environment_mode: auto
```

Options:

- `entity`: Required light group entity.
- `name`, `icon`: Optional display overrides.
- `detail`: Detail layout, without scene shortcuts.
- `path`, `dashboard`: Optional dashboard navigation; `dashboard` defaults to the current dashboard. Only internal paths are followed.
- `shortcuts`: Number of recent scene shortcuts (0 to 6, default 3).
- `hue_group`: Override the Hue group name when its HA light label differs. Also lets a non-Hue light (for example a light group helper) show a Hue room's scenes; see [Scene discovery](#scene-discovery).
- `scene_discovery`: `auto`, `manual` or `off`. Manual uses the configured `scenes` list.
- `scenes`: Explicit scene entity IDs; an empty manual list shows no scenes. Legacy configurations without a mode still use the explicit list if present.
- `additional_power_entities`: Extra light entities included in the power toggle.
- `media_player`: Optional volume control.
- `tablet_layout`: Compact tablet layout.
- `environment_mode`: `auto`, `manual` or `off`. Defaults to `auto` in detail layout and `off` otherwise.
- `area`: Optional HA area ID for sensor discovery.
- `environment`: Optional array of preferred sensor entities, matched by device class.
- `temperature_entity`, `humidity_entity`: Explicit numeric sensors; device class not required.
- `show_temperature`, `show_humidity`: Set `false` to hide an individual reading.

Automatic environmental discovery uses temperature and humidity device classes, area and device registry metadata. No particular sensor manufacturer is required. Unavailable or non-numeric readings are omitted. Explicitly designated readings retain the sensor's reported unit. Thermostat attributes can be exposed as template sensors if needed.

### Controls and accessibility

- **Brightness and volume sliders are drag-only.** Drag the round thumb; the level is sent once, when you let go. Tapping the track does nothing, so a stray touch never changes the lights.
- **Tap the thumb** (without dragging) to open Home Assistant's more-info dialog for the light or speaker. That dialog offers tap-to-set controls, so dragging is never the only way to adjust a level.
- **Keyboard:** focus a slider and use the arrow keys (5% steps). Home and End jump to the minimum and maximum. The volume slider has no End key, so a key press never sets a speaker to full volume. The change is sent once, 300 ms after the last key press or when focus leaves the slider.
- A light that is off is announced as "Off" by screen readers.
- The volume slider shows a dashed thumb when the speaker does not report its volume; the last requested setting is labelled as such, not as a measured value.

## Scene grid

```yaml
type: custom:hue-scene-grid
room: light.example_room
columns: 3
```

Supports `hue_group`, `scene_discovery`, `scenes`, the playback options and the shared color options below.

## Individual scene

```yaml
type: custom:hue-scene-card
entity: scene.example_evening
room: light.example_room
```

The room is optional; set it if automatic association is ambiguous. Optional `color_from` and `color_to` override the scene gradient when both are valid six-digit hex colors. With the companion, the selection marker uses bridge-reported scene status. Without it, the marker is a local browser interaction heuristic.

Scene tiles are 70 CSS pixels high. Keyboard focus is shown as a ring inside the tile, and the active scene is exposed to assistive technology with `aria-current`.

## Scene discovery

Automatic discovery matches a room's light to the scenes whose Hue group has the same name, within the same Hue bridge.

- Home Assistant's Hue integration marks room and zone lights with `is_hue_group` and `hue_type`, and scenes with `group_type`. When the configured light is such a group, a bulb that merely shares the room's name does not block discovery, and a room and a zone with the same name each get their own scenes.
- If two rooms still cannot be told apart, no scenes are shown rather than mixing them; configure `scenes` explicitly.
- With `hue_group` set on a light that is not a Hue entity (for example a light group helper), the scenes of that Hue group are used, provided they all come from one bridge and one group type.

## Scene colors

All three scene-showing card types support:

- `scene_colors`: `auto` (default) or `neutral`.
- `palette_entity`: Optional override for the automatically discovered Hue Scene Palette companion. The provider must expose a `palettes` attribute mapping scene IDs to two hex colors.
- `scene_palettes`: Optional map of scene entity IDs to two six-digit hex colors.

```yaml
scene_palettes:
  scene.example_evening:
    - "#123456"
    - "#abcdef"
```

Manual colors take precedence over scene palette attributes and provider data. When no explicit provider is configured, cards discover the optional companion by its versioned attributes. Neutral gradients are used if no valid colors are available. Native Hue palette attributes are not assumed to be available.

## Scene playback

Room, scene grid and individual scene cards support `activation_mode`: `follow` (default), `dynamic` or `static`. The scene grid and individual tiles also support `show_playback` (default `true`). Dynamic-capable tiles have a play/pause control.

The companion (version 0.2.0 or newer) supplies live bridge scene status and explicit static recall; with it, the room card's background follows the scene the bridge reports as active. Without the companion, native Hue dynamic activation is available, but playback status is unknown and explicit static recall of a dynamic scene is not possible. The card does not silently substitute a normal recall: it shows a notification explaining that the companion is required.

Stopping animation reapplies the saved static scene; it does not freeze the current frame or edit the saved autoplay preference.

Non-dynamic scenes with explicit Hue effects show a passive effect icon when the companion (0.2.2 or newer) reports them. Dynamic playback controls take priority; normal scenes have no indicator.

## Scrolling light cards

```yaml
type: custom:hue-light-scroll
cards:
  - type: light
    entity: light.example_lamp
```

This container wraps ordinary Lovelace card configurations. It compacts native horizontal light tiles that have a single bottom brightness feature. Set `compact_lights: false` to retain native spacing. Other nested card types and feature arrangements are unchanged. The optional style targets the native tile's shadow structure and falls back to the ordinary tile when unsupported by a Home Assistant frontend version.

## Development

Requires Node.js 20 or newer, npm, and (for the browser smoke test) Python 3 and Firefox.

```sh
npm ci
npm test               # unit, regression and bundle-compatibility tests
npm run build          # dist/hue-room-cards.js (ES2019, self-contained)
npm run test:browser   # headless Firefox against simulated HA state
npm run check          # all of the above
npm run benchmark      # synthetic logic benchmark
npm audit
```

The browser smoke test simulates Home Assistant states and services; it is not a live hardware test. See `RELEASING.md` for the release process and `CHANGELOG.md` for changes.

## License

Licensed under the [Apache License, Version 2.0](LICENSE) (SPDX: `Apache-2.0`). Third-party dependencies retain their own licenses.
