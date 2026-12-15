# Hue Room Cards

Custom Home Assistant dashboard cards for Philips Hue, with scene-aware colors, room controls, and compact scrolling layouts.

<p>
  <img src="assets/screenshots/room-overview.jpg" width="320" alt="Room overview">
  <img src="assets/screenshots/room-detail.jpg" width="320" alt="Room detail">
</p>

## Features

- Scene-aware room backgrounds with adjustable opacity and optional frosted glass.
- Room power and brightness controls.
- Automatic scene discovery and recent scene shortcuts.
- Dynamic scene playback controls and effect indicators.
- Horizontally scrolling scene and light grids; short scene lists center automatically.
- Optional temperature, humidity, and speaker volume.
- Mobile, compact and tablet layouts.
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

<p>
  <img src="assets/screenshots/visual-editor.jpg" width="320" alt="Visual editor">
  <img src="assets/screenshots/editor-layout.jpg" width="320" alt="Layout controls with background opacity, scene color opacity and glass effect">
</p>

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
| `path` | Room view path, optionally with a hash |
| `dashboard` | Target dashboard |
| `shortcuts` | Recent scene shortcuts, 0–6 (default: 3) |
| `additional_power_entities` | Additional lights controlled by the power button |
| `media_player` | Speaker volume control |
| `tablet_layout` | Compact tablet layout |
| `compact_mode` | Reduce vertical spacing without shrinking controls (default: false; ignored in tablet layout) |
| `background_opacity` | Neutral background opacity, 0–100 (default: 100) |
| `scene_color_opacity` | Scene gradient opacity, 0–100 (default: 100) |
| `glass_effect` | Frosted glass surface (default: false) |

For a translucent room card with vivid scene colors:

```yaml
type: custom:hue-room-card
entity: light.example_room
background_opacity: 25
scene_color_opacity: 75
glass_effect: true
```

Both sliders accept whole percentages and default to 100%. Off, detail and neutral/fallback backgrounds use Background opacity. Optional glass adds a tinted, blurred surface without fading controls; it may affect scrolling on older tablets.

### Pop-ups (optional)

Optional integration with [Bubble Card by Clooos](https://github.com/Clooos/Bubble-Card) (MIT license) lets you display a Room View in a pop-up. Set the room card's path to the dashboard URL and pop-up hash:

```yaml
type: custom:hue-room-card
entity: light.example_room
path: /my-dashboard/home#bedroom
compact_mode: true
```

Add a Bubble Card pop-up with the matching hash and your room detail cards. Bubble Card is not required for Hue Room Cards.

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

Two-row scene grid with automatic centering for short lists and horizontal scrolling for longer lists. Supports automatic discovery, manual scenes, custom colors and playback controls.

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

Manual scene colors take precedence over automatically discovered scene palettes. Room backgrounds use a confirmed active room scene when available, otherwise the current RGB colors of lit room members (or the room light itself). If neither live colors nor playback status are available, the last scene palette is a compatibility fallback. Without confirmed playback status (including dynamic scenes without the companion), live RGB changes can update the background as the lights change; install the companion for stable active-scene gradients. Neutral mode disables colored backgrounds. Scene shortcuts still follow room scene history.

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

For automatic discovery instead of an explicit card list:

```yaml
type: custom:hue-light-scroll
room: light.example_room
```

The scroll grid discovers individual lights from the room's membership, including nested groups, and updates when members change. Dimmable lights get a brightness slider; on/off-only lights do not. Explicit nonempty `cards` lists override discovery (omit `cards` entirely to use auto mode). Automatic discovery requires a room group exposing member entity IDs; tiles are sorted by entity ID, and last known membership is retained during temporary unavailability.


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
npm run build
npm run check
npm run benchmark
npm audit
```

See the [changelog](CHANGELOG.md) for updates.

## License

[Apache License 2.0](LICENSE)

Independent community project, not affiliated with Philips Hue or Home Assistant.
