# Review candidate after independent review

Unpublished. Independent review implemented B1–B9 and I1, I2, I8, with
additional cancellation and bridge-disambiguation safeguards.

## Reproduce
    npm ci
    npm run check
    npm run benchmark
    npm audit

December 6, 2026: independently reproduced 52 Node tests and 97 browser checks
on the submitted archive. After additional safeguards, 55 Node tests and 98
browser checks passed. The submitted archive benchmark was 3.35 ms median,
4.14 ms p95 (30 rooms, 600 scenes, 4000 other entities); not a rendering benchmark.
npm audit reported zero known vulnerabilities.

Changes following the independent review:
- Cancel unsent input on disconnection/reconfiguration; cancel stale pointer gestures.
- Reset pending values when reconfiguring a room.
- Require a provably common bridge for multi-scene explicit group overrides.
- Never associate a scene with a known incompatible group type.

Drag-only behavior is preserved; tapping a thumb opens native more-info.
Track taps do nothing. Live touch, visual editor save/reopen, older browsers,
theme contrast, and clean HACS installation remain to be tested.

The declared frontend minimum is HA 2026.12.0. Earlier real frontends are
not yet verified. GitHub CI passed unit and bundle tests, dependency audit,
build, Firefox smoke tests and benchmark. HACS validation was skipped while private.
See RELEASING.md for repository identity, screenshots and packaging gates.

## License

Apache-2.0 adopted by the owner. The runtime bundle contains only project modules. esbuild and Acorn are MIT-licensed development tools and are not distributed in the bundle. No copied third-party source or required additional attribution was identified in the inspected tracked files; this is not an exhaustive provenance audit.
