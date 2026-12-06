# Review notes

Development snapshot; not a public release.

## Verification

- Node unit tests: 27 passing.
- Firefox DOM smoke test: 33 checks passing; simulated HA state and service calls.
- npm audit: zero reported known vulnerabilities in the pinned dependency tree.
- Scale benchmark: 30 rooms, 600 scenes, 4,000 additional entities, 100 measured state snapshots. Median 49.18 ms before indexing, 3.30 ms after. p95 57.52 ms before, 4.11 ms after. This is a logic benchmark, not a device rendering benchmark.
- Screen-width layout checks: 320, 375, 768, 1024 CSS pixels in Firefox.
- Missing device and scene recovery, unknown (never activated) scene support, text escaping, internal navigation checks.

## Reproduce

npm ci
npm run check
npm run benchmark
npm audit

## Independent review priorities

- HA state and registry snapshot identity assumptions, multi-bridge and renamed group matching.
- Native editor compatibility and preserving unspecified/default values.
- Optimistic control state, asynchronous service failures, repeated input, accessibility.
- Theme contrast, responsiveness, touch behavior, CSS isolation and lifecycle.
- Palette schema interoperability, malicious input, no unnecessary network access.
- Review browser smoke fixtures for coverage gaps.

## Outstanding validation

Physical mobile/tablet performance, actual HA visual editor save/reopen, theme
contrast and clean install/remove in an isolated HA instance. Do not infer
compatibility with every HA version, browser or configuration from these tests.
