# Skills Catalog

| Skill | Description | Task / Command |
|---|---|---|
| [`tscircuit`](skills/tscircuit/SKILL.md) | Create, edit, and debug electronic circuits, schematics, PCB layouts, and assembly drawings with tscircuit. | `task dev`, `task new BOARD=<name>`, `task verify BOARD=<name>` |
| [`release`](skills/release/SKILL.md) | Cut independent per-board releases using `boards/<board>/board.json` and `<board>/v<semver>` tags. | `task release BOARD=<name> [BUMP=patch\|minor\|major\|<ver>]` |
| [`release-summary`](skills/release-summary/SKILL.md) | Generate categorized per-board release notes scoped to `boards/<board>` and `lib/` and update GitHub release in-place. | `task release:summary BOARD=<name> [-- <range>]` |
