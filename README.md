# Hue Room Cards

Custom Home Assistant dashboard cards for Philips Hue, with scene-aware colors, room controls, and compact scrolling layouts.

<p>
  <img src="assets/screenshots/room-overview.jpg" width="320" alt="Room overview">
  <img src="assets/screenshots/room-detail.jpg" width="320" alt="Room detail">
</p>

## Features

- Dynamic room backgrounds based on active scenes.
- Room power and brightness controls.
- Automatic scene discovery and recent scene shortcuts.
- Dynamic scene playback controls and effect indicators.
- Horizontally scrolling scene and light grids.
- Optional temperature, humidity, and speaker volume.
- Mobile and tablet layouts.
- Visual configuration editor.

<img src="assets/screenshots/room-demo.gif" width="360" alt="Interactive demo">

## Installation

**Requirements:** Home Assistant 2026.12 or newer and the Philips Hue integration.

### Marketplace / HACS

1. Open Custom repositories.
2. Add `https://github.com/johnhaxx/hue-room-cards` as a Dashboard repository.
3. Install Hue Room Cards.
4. Reload your browser.

### Manual

1. Download `hue-room-cards.js` from the latest release.
2. Copy it to `/config/www/`.
3. Add `/local/hue-room-cards.js` as a JavaScript module under Dashboard Resources.

### Optional companion

Install [Hue Scene Palette](https://github.com/johnhaxx/hue-scene-palette) for representative scene gradients, live playback status, and special effect indicators.

The cards work without the companion using neutral or manually configured colors.

## Configuration

Room and scene cards support Home Assistant's visual configuration editor.

<img src="assets/screenshots/visual-editor.jpg" width="320" alt="Visual editor">

### Room card

![Room card](assets/screenshots/room-card.jpg)

```yaml
type: custom:hue-room-card
entity: light.example_room
```

| Option | Description |
|---|---|
| `entity` | Room light group |
| `name` | Display name override |
| `icon` | Custom room icon |
| `detail` | Detail layout without scene shortcuts |
| `path` | Room dashboard navigation path |
| `dashboard` | Target dashboard |
| `shortcuts` | Recent scene shortcuts, 0–6 (default: 3) |
| `additional_power_entities` | Additional lights controlled by the power button |
| `media_player` | Speaker volume control |
| `tablet_layout` | Compact tablet layout |
| `background_opacity` | Neutral background opacity, whole number 0–100% (default: 100) |
| `scene_color_opacity` | Scene palette opacity, whole number 0–100% (default: follows background opacity) |
| `glass_effect` | Frosted glass surface (default: false) |

Adjust Background opacity and Scene color opacity independently in the visual editor to keep a neutral room translucent while showing vivid scene colors. The scene slider applies when the existing scene selection has a palette; off, detail, missing-palette and neutral-mode backgrounds use Background opacity. At 0%, the corresponding background is transparent unless Glass effect is enabled. Glass effect keeps a subtle tinted, blurred surface with a soft shadow.

### Environmental readings

```yaml
environment_mode: auto
```

Temperature and humidity sensors can be discovered automatically by area or selected manually. No specific sensor brand is required.

| Option | Description |
|---|---|
| `environment_mode` | `auto`, `manual`, or `off` |
| `area` | Override the room's area |
| `environment` | Preferred sensor entities |
| `temperature_entity` | Temperature sensor |
| `humidity_entity` | Humidity sensor |
| `show_temperature` | Show temperature |
| `show_humidity` | Show humidity |

Environmental readings are enabled by default in detail layouts and disabled in overview layouts.

### Scene grid

```yaml
type: custom:hue-scene-grid
room: light.example_room
columns: 3
```

Displays room scenes in a horizontally scrolling, two-row grid. Supports automatic discovery, manual scene selection, custom colors, and playback controls.

### Individual scene

```yaml
type: custom:hue-scene-card
entity: scene.example_evening
room: light.example_room
```

Displays a single scene tile. The room association is optional. Use `color_from` and `color_to` to override the gradient.

### Scene discovery

| Option | Description |
|---|---|
| `scene_discovery` | `auto`, `manual`, or `off` |
| `scenes` | Explicit scene entity IDs |
| `hue_group` | Override the Hue group name |

Automatic discovery matches scenes to their Hue room or zone. Use manual selection if the room cannot be identified unambiguously.

### Scene colors

| Option | Description |
|---|---|
| `scene_colors` | `auto` or `neutral` |
| `palette_entity` | Custom palette provider |
| `scene_palettes` | Manual scene gradients |

```yaml
scene_palettes:
  scene.example_evening:
    - "#123456"
    - "#abcdef"
```

Manual colors take precedence over automatically discovered palettes.

### Scene playback

| Option | Description |
|---|---|
| `activation_mode` | `follow`, `dynamic`, or `static` |
| `show_playback` | Show dynamic scene controls |

The default `follow` mode respects the scene's saved Hue settings.

With Hue Scene Palette installed, scene tiles display live playback status and special effect indicators. Stopping playback recalls the saved static scene.

### Scrolling light cards

```yaml
type: custom:hue-light-scroll
cards:
  - type: light
    entity: light.example_lamp
```

A compact, horizontally scrolling container for standard Home Assistant cards.

Set `compact_lights: false` to preserve native light tile spacing.

## Controls

- Drag slider thumbs to adjust brightness or volume.
- Tap a thumb to open native device controls.
- Tap scene tiles to activate scenes.
- Use play/pause controls to start or stop dynamic playback.
- Swipe or use the edge arrows to scroll.
- Keyboard navigation and slider adjustment are supported.

## Development

```bash
npm ci
npm run check
npm run benchmark
npm audit
```

See the [changelog](CHANGELOG.md) for updates.

## License

[Apache License 2.0](LICENSE)

Independent community project, not affiliated with Philips Hue or Home Assistant.
