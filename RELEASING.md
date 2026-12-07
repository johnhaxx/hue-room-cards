# Releasing

## One-time setup (open publication gates)

- [ ] Choose a license and add `LICENSE`; update the License section of `README.md`.
- [ ] Create the public repository; replace `<REPOSITORY_URL>` in `README.md`.
- [ ] Add a repository description and topics (HACS default-repository requirement).
- [ ] Add sanitized screenshots to `README.md` (no real household names or entities).
- [ ] Confirm the minimum Home Assistant version in `hacs.json` (currently 2026.1.0) on a real installation of that version.
- [ ] Verify on real hardware: mobile touch dragging, thumb tap to more-info, keyboard, a screen reader, the visual editor (save and reopen), and a clean HACS installation.

## Each release

1. Update `version` in `package.json` and move the `CHANGELOG.md` entries under the new version.
2. Run `npm ci && npm run check && npm audit` locally.
3. Commit, then publish a GitHub release tagged `vX.Y.Z` (matching `package.json`).
4. The **Release** workflow checks the tag, runs the tests, builds `dist/hue-room-cards.js` and attaches it to the release. HACS installs that asset.
