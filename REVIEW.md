# Independent review candidate

Unpublished source snapshot. The candidate is not yet installed in the live dashboard.

## Verification, December 6, 2026

- 31 Node tests and 78 headless Firefox checks passed.
- npm audit reported zero known dependency vulnerabilities.
- Build: 61.6 KB, one JavaScript module, esbuild pinned in the lockfile.
- Synthetic logic benchmark (30 rooms, 600 scenes, 4000 other entities, 100 snapshots):
  median 3.19 ms, p95 4.08 ms. Not a rendering/device benchmark.
- Earlier development builds were tested by the owner in the live dashboard.

## Changes during review

- Shared drag and CSS implementation for brightness/volume.
- Drag cancellation, keyboard input, pending refresh timers, stale failed light commands.
- Refresh room name and group associations from current HA state.
- Guard asynchronous scene selection against reconfiguration.
- Normal recall for non-dynamic scenes; optional companion required for explicit
  static recall of dynamic scenes.
- Reset light-scroll lifecycle state on reconfiguration.

## Reproduce

    npm ci
    npm run check
    npm run benchmark
    npm audit

## Review priorities / known limitations

- HA state/registry snapshot identity assumptions and duplicate group names.
- Native tile compact styling depends on frontend shadow DOM structure; can be disabled.
- Timers, overlapping service calls, scene-selection heuristics, unknown speaker
  volume (last request is not a confirmed reading), reconfiguration and disconnection.
- Real mobile touch gestures, keyboard and screen-reader access, theme contrast,
  narrow layouts, actual HA visual editor save/reopen and clean installation.
- Browser smoke tests simulate HA states and services; they are not live hardware tests.
- The companion publishes a versioned attribute map; inspect compatibility and visibility
  of its scene metadata for restricted HA users.
- No household-specific configuration is required; examples use generic entities.

## Publication gates

Choose a license and real repository owner; add support links, release workflow,
sanitized screenshots, and validate with current Marketplace/HACS checks.
The built module is included in the review archive, but a public repository must
ship the matching release asset or tracked dist module. No public release yet.
