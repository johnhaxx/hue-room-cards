# Changelog

## 0.1.0-beta.4

### Added
- Optional automatic individual light discovery in hue-light-scroll using the room light group. Manual card lists remain supported.

### Fixed
- Room card backgrounds follow actual light colors after zone scene activation or manual color changes, while preserving confirmed active room scene palettes (#5).

### Changed
- Without confirmed scene playback status, live RGB colors take precedence over historical scene palettes (including manual palette overrides). Dynamic lights may therefore change the card gradient as their reported colors change; the companion preserves a stable gradient for confirmed active scenes.

## 0.1.0-beta.3

### Added
- Optional Compact Mode (`compact_mode`) reduces room card height without shrinking controls.
- Short scene grids center automatically while longer lists remain scrollable.
- Document optional Bubble Card pop-up navigation.

## 0.1.0-beta.2

### Added
- Per-room background opacity slider (0–100%), revealing dashboard wallpaper without fading controls; the original appearance is preserved by default.
- Optional frosted glass effect for room cards, independent of background opacity.
- Independent scene color opacity slider (0–100%). Both opacity sliders default to 100%.

### Changed
- Transparent card surface with smooth transitions between scene and neutral opacity.
- Glass blur uses a literal WebKit-prefixed value for older Safari versions.

## 0.1.0-beta.1

### Fixed
- Refused playback requests (static recall of a dynamic scene without the companion, or dynamic playback without any capable service) now show a Home Assistant notification instead of failing silently.
- Holding an arrow key on a slider no longer floods the Hue bridge: keyboard changes preview immediately and are sent once, 300 ms after the last key or on blur.
- The volume slider no longer jumps to 100% on End.
- Automatic scene discovery works for single-bulb rooms whose bulb shares the room's name, and for rooms and zones with the same name (uses HA's `is_hue_group`, `hue_type` and `group_type` attributes).
- Scene grid labels follow a room rename.
- Scene tiles show a keyboard focus ring that the scroller cannot clip; the active tile uses `aria-current` instead of `aria-pressed`.
- Option types are validated: `path: 2` and `name: 2024` are accepted as text; objects, lists and booleans in text options, and malformed `scene_palettes`, are reported as configuration errors.
- The bundle targets ES2019 and avoids newer built-ins and the CSS `inset` shorthand, so it loads on older wall tablets.

### Added
- Tapping a slider thumb without dragging opens the entity's more-info dialog: a single-pointer alternative to dragging. Track taps still do nothing.
- An invisible, larger touch target around each slider thumb (44 px wide), sized so it never covers neighbouring controls.
- Dropdowns in the visual editor state their default in the helper text.
- With the companion, the room background follows the scene the bridge reports as active.
- `hue_group` can point a non-Hue light (for example a light group helper) at a Hue group's scenes.
- Screen readers announce an off light's brightness as "Off".
- CI, release and Dependabot workflows; HACS installation documentation.
