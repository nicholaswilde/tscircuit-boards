---
name: release-summary
description: Generates per-board GitHub release notes from git logs scoped to boards/<board> and lib/ using scripts/release_summary.py. Trigger: /release-summary, "release summary", "generate release notes".
---

# /release-summary [board] [range]

Generates categorized Markdown release notes for a single board and updates the existing GitHub release in-place.

## Protocol

1. **Resolve Board**: Pass `--board <name>`, let it infer from `<board>/vX.Y.Z` tag range, or rely on `BOARD` from environment / root `.env`.
2. **Preview or Update**:

   ```bash
   # Preview without updating GitHub
   rtk task release:summary BOARD=<board> -- --dry-run
   rtk uv run scripts/release_summary.py --board <board> [range] --dry-run

   # Update existing GitHub release in-place
   rtk task release:summary BOARD=<board> -- [range]
   rtk uv run scripts/release_summary.py --board <board> [range]
   ```

   - Range accepts `<board>/v0.1.0..v0.2.0`, `<board>/v0.1.0..<board>/v0.2.0`, `v0.1.0..v0.2.0` (auto-prefixed with `<board>/`), `<board>/v0.1.0 to <board>/v0.2.0`, or a single tag.
   - Omit range to auto-select the latest two `<board>/v*` tags (or single tag / `HEAD`).
   - Pass `--all-paths` to include commits outside `boards/<board>` and `lib/`.

3. **Special Thanks**: Pass `--thanks "<Name>"` (and optional `--for "<reason>"`) or a full message to emit `### 🙏 **Special Thanks**`.
4. **Release Flags**: Updates in-place via `gh release edit` without forcing `--draft`, `--prerelease`, or `--latest`; pass them explicitly when needed. Falls back to `gh release create --draft --latest=false` if the release does not exist yet.
5. **PR & Issue Refs**: Deduplicates `#N` and GitHub issue/PR URLs from subjects and bodies; merges inline on categorized bullets and places remaining refs under `**Related Issues & PRs**`.
