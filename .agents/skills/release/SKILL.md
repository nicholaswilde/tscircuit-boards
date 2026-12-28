---
name: release
description: Cuts independent per-board releases in the tscircuit-boards megarepo using boards/<board>/board.json and <board>/v<semver> tags via scripts/release.sh. Trigger: /release, "release board", "cut release", "tag release".
---

# /release [board] [patch|minor|major|<version>]

Cuts a versioned GitHub Release for a single board using `boards/<board>/board.json` and `<board>/v<semver>` tags.

## Protocol

1. **Resolve Board**: Use explicit `<board>` arg, else read `BOARD=` from root `.env` (never print unrelated keys or commit `.env`).
2. **Dry-Run First (optional / when confirming)**:

   ```bash
   rtk task release BOARD=<board> [BUMP=<patch|minor|major|ver>] -- --dry-run
   # or
   ./scripts/release.sh --dry-run <board> [patch|minor|major|<ver>]
   ```

3. **Cut Release**: Runs `task verify BOARD=<board>`, bumps `boards/<board>/board.json`, checks JSON with Biome, commits `chore(release): bump <board> to v<version>` if changed, tags `<board>/v<version>`, and pushes atomically to `origin main`:

   ```bash
   rtk task release BOARD=<board> [BUMP=<patch|minor|major|ver>]
   # or
   ./scripts/release.sh <board> [patch|minor|major|<ver>]
   ```

   - Initial release with no `<board>/v*` tag uses `board.json` version (e.g. `0.1.0`) when `BUMP` is omitted.
   - Subsequent releases with no `BUMP` default to `patch`.
   - Releases must run from a clean `main` branch.

4. **Monitor Release Workflow**: Triggered on `*/v[0-9]+.[0-9]+.[0-9]+` and prerelease tags:

   ```bash
   rtk gh run list --workflow=release.yml --limit 5 | cat
   rtk gh release view <board>/v<version> | cat
   ```

   Releases publish with `--latest=false` so one board never hijacks the repo-wide Latest badge.
   Attached assets include Gerbers zip, KiCad zip, STEP, schematic PDF, `circuit.json`, SVG/PNG previews, combined bundle zip, `LICENSE`, `README.md`, and `SHA256SUMS`.
