# Releasing

## One-time setup (open publication gates)

- [x] Adopt Apache-2.0; include the full license in the repository and distribution.
- [x] Assign the repository URL and update installation instructions.
- [ ] Make the repository public after privacy review and hardware verification.
- [x] Add a repository description and topics (HACS default-repository requirement).
- [x] Add sanitized screenshots and an animated demonstration to `README.md`.
- [ ] Optional: add a landscape tablet screenshot.
- [ ] Confirm the minimum Home Assistant version in `hacs.json` (currently 2026.12.0) on a real installation of that version.
- [ ] Verify on real hardware: mobile touch dragging, thumb tap to more-info, keyboard, a screen reader, the visual editor (save and reopen), and a clean HACS installation.

- [x] Pass private-stage GitHub automated tests and validation.
- [ ] Run full HACS validation after changing repository visibility to public; the private-repository job is intentionally skipped.

## Each release

1. Update `version` in `package.json` and move the `CHANGELOG.md` entries under the new version.
2. Run `npm ci && npm run check && npm audit` locally.
3. Commit, then publish a GitHub release tagged `vX.Y.Z` (matching `package.json`).
4. The **Release** workflow checks the tag, runs the tests, builds `dist/hue-room-cards.js` and attaches it to the release. HACS installs that asset.
