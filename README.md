# Hue Room Cards

A set of dashboard cards for Home Assistant, designed around Hue rooms and scenes.
Unpublished development preview. Earlier builds were tested in a live HA dashboard with a Hue Bridge Pro; this review candidate has automated verification only.

## Development

Requires Node.js, npm and (for the browser smoke test) Python 3 and Firefox.

    npm ci
    npm test
    npm run build
    python3 tests/browser-smoke.py

The build produces dist/hue-room-cards.js, a self-contained JavaScript module.
To test in Home Assistant, copy the bundle into the configuration www directory
and register it as a JavaScript module resource. Do not replace older resources
until compatibility has been tested.

## Visual configuration

Add Hue room card, Hue scene grid, or Hue scene card using the dashboard card
picker. Each uses Home Assistant's native visual configuration form, with entity
selectors, optional control settings, and expandable sections.

Room and grid scene discovery supports automatic, manual, and disabled modes.
The single-scene editor can override its gradient with two hex colors. Advanced
per-scene color maps and the arbitrary nested cards in the scrolling light
container remain YAML configuration options.

## Room card

    type: custom:hue-room-card
    entity: light.example_room
    environment_mode: auto

Options:

- entity: Required light group entity.
- name, icon: Optional display overrides.
- detail: Detail layout, without scene shortcuts.
- path, dashboard: Optional dashboard navigation; dashboard defaults to the current dashboard.
- shortcuts: Number of recent scene shortcuts (0 to 6, default 3).
- hue_group: Override the Hue group name when its HA light label differs.
- scene_discovery: auto, manual or off. Manual uses the configured scenes list.
- scenes: Explicit scene entity IDs; an empty manual list shows no scenes. Legacy configurations without a mode still use the explicit list if present.
- additional_power_entities: Extra light entities included in the power toggle.
- media_player: Optional volume control.
- tablet_layout: Compact tablet layout.
- environment_mode: auto, manual or off. Defaults to auto in detail layout and off otherwise.
- area: Optional HA area ID for sensor discovery.
- environment: Optional array of preferred sensor entities, matched by device class.
- temperature_entity, humidity_entity: Explicit numeric sensors; device class not required.
- show_temperature, show_humidity: Set false to hide an individual reading.

Automatic environmental discovery uses temperature and humidity device classes,
area and device registry metadata. No particular sensor manufacturer is required.
Unavailable or nonnumeric readings are omitted. Explicitly designated readings
retain the sensor's reported unit. Thermostat attributes can be exposed as
template sensors if needed.

## Scene grid

    type: custom:hue-scene-grid
    room: light.example_room
    columns: 3

Supports hue_group, scene_discovery, scenes and the shared palette options below. When two rooms
cannot be distinguished by available metadata, configure scene IDs explicitly.

## Individual scene

    type: custom:hue-scene-card
    entity: scene.example_evening
    room: light.example_room

The room is optional; use it if automatic association is ambiguous.
Optional color_from and color_to fields override the scene gradient when both are valid six-digit hex colors. With the companion, the selection marker uses bridge-reported scene status. Without it, the marker is a local browser interaction heuristic.

## Scene colors

All three card types support:

- scene_colors: auto (default) or neutral.
- palette_entity: Optional override for the automatically discovered Hue Scene Palette companion. The provider must expose a palettes attribute mapping scene IDs to two hex colors.
- scene_palettes: Optional map of individual scene entity IDs to two six-digit hex colors.

Example:

    scene_palettes:
      scene.example_evening:
        - "#123456"
        - "#abcdef"

Manual colors take precedence over available scene palette attributes and provider data. When no explicit provider is configured, cards discover the optional companion by its versioned attributes. Neutral gradients are used if no valid colors are
available. No direct connection to the Hue bridge or bridge credentials is required.
Native Hue palette attributes are not assumed to be available.

## Scrolling light cards

    type: custom:hue-light-scroll
    cards:
      - type: light
        entity: light.example_lamp

This container can wrap ordinary Lovelace card configurations.

## Status

The core modules have unit tests and a headless Firefox test using simulated Home
Assistant states and service calls. The visual editor schemas and default configurations are tested; interactive editing was verified with an earlier development build. A clean installation and cross-browser/device compatibility still need verification. License selection and Marketplace packaging remain release gates.

## Scene playback

Room, scene grid, and individual scene cards support activation_mode:
follow (default), dynamic, or static. The scene grid and individual tiles also
support show_playback (default true). Dynamic-capable tiles have a play/pause
control. The companion version 0.2.0 supplies live bridge scene status and
explicit static recall. Without the companion, native Hue dynamic activation is
available, but playback status is unknown and explicit static recall of a dynamic
scene is not guaranteed, so the card does not silently substitute normal recall.
Stopping animation reapplies the saved static scene; it does not freeze the
current frame or edit the saved autoplay preference.
Scene tiles are 70 CSS pixels high in this development build.

The scrolling light container compacts native horizontal light tiles that have a
single bottom brightness feature. Set `compact_lights: false` to retain native
spacing. Other nested card types and feature arrangements are unchanged. The
optional style targets the native tile's shadow structure and falls back to the
ordinary tile when unsupported by a Home Assistant frontend version.

Non-dynamic scenes with explicit Hue effects show a passive effect icon when
the companion (0.2.2 or newer) reports them. Dynamic playback controls take
priority; normal scenes have no indicator.
