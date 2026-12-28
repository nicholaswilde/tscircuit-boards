<!-- rtk-begin -->
## RTK Command Guidelines

- **Git Operations**: Prefix `git` commands with `rtk` (e.g., `rtk git status`, `rtk git diff`, `rtk git log`, `rtk git commit`, `rtk git push`).
- **GitHub CLI**: Prefix `gh` commands with `rtk` and pipe to `cat` (e.g., `rtk gh issue list | cat`, `rtk gh pr status | cat`). Always pipe to bypass interactive pagers.
- **File & Directory Inspection**: Use `rtk ls`, `rtk tree`, `rtk find`, `rtk fd`, or `rtk read` when listing or reading files for token-optimized output.
- **Searching**: Use `rtk rg` or `rg` (ripgrep) for line search pattern matching to save tokens.
- **Node/Task Tools**: Prefix `npx` and `task` commands with `rtk` (e.g., `rtk npx <cmd>`, `rtk task ...`).
- **Ripwire Operations**: Prefix `ripwire` commands with `rtk` (e.g., `rtk ripwire <dir> --for="<task>"`). Always invoke via CLI, never register or use MCP.
- **Build & Test Outputs**: Use `rtk err` or `rtk test` when running build/test commands to filter output to errors/failures only (e.g., `rtk test task test`).
- **Raw Diagnostics**: Use `rtk proxy <cmd>` only when raw, unfiltered output is required to diagnose a failing test, DRC violation, or autorouter error.
- **Exceptions**: Inside `ctx_execute` / `ctx_batch` sandbox code, skip `rtk` (only printed output enters context). Drop `rtk` when exact raw bytes or patch required (`git diff` patch).
<!-- rtk-end -->

<!-- context-mode-begin -->
## Context-Mode Routing Guidelines

- **Derive, Do Not Dump**: Do NOT use `ctx_execute` (with or without `file`) to dump whole file or full config. Print only specific value, matches, count, or known line range needed.
- **Tool Call Surface**: When using MCP wrappers, call `call_mcp_tool` with `ServerName: "context-mode_context-mode"` (or `"context-mode"`) and `ToolName: "ctx_execute"`, `"ctx_batch"`, `"ctx_index"`, `"ctx_search"`, `"ctx_resume"`, `"ctx_stats"`, or `"ctx_doctor"`.
- **Plugin MCP Server**: Retain plugin MCP server; do not duplicate `context-mode` in `mcp_config.json`.
- **Mandatory Routing**:
  - For analyze/count/filter/compare/search/parse/transform tasks, write code with `ctx_execute` and print only final answer.
  - For analyzing/exploring inside file, use `ctx_execute` with `file` param (pass absolute path if MCP CWD differs from repo root). Use native `read_file` only when editing requires exact bytes or small known range.
  - Use `ctx_batch` for multi-command repository reconnaissance.
  - Use `ctx_execute` for shell commands whose output may exceed short fixed answer.
  - Use `ctx_index` (`url`) for web content, then `ctx_search` to query it.
  - Return only derived answers, concise summaries, selected snippets, or file paths.
<!-- context-mode-end -->

<!-- ponytail-begin -->
## Ponytail (Lazy Senior Dev Mode) Guidelines

- **Stop at first rung that holds**:
  1. Need to build at all? (YAGNI)
  2. Already in codebase? Reuse existing helpers/utils/patterns.
  3. Stdlib does it? Use it.
  4. Native platform feature covers it? Use it.
  5. Installed dependency solves it? Use it.
  6. Can be one line? One line.
  7. Only then: write minimum working code.
- **Bug fix = root cause, not symptom**: Fix shared function/path rather than individual callers.
- **Rules**:
  - No unrequested abstractions, boilerplate, or avoidable dependencies.
  - Deletion over addition. Boring over clever. Fewest files possible.
  - Shortest working diff wins once problem understood.
  - Mark deliberate simplifications cutting real corner with `ponytail:` comment naming ceiling and upgrade path.
  - Ensure logic leaves behind ONE runnable check (assert-based demo/self-check or small test file). Trivial one-liners need none.
<!-- ponytail-end -->

<!-- caveman-begin -->
## Caveman Guidelines

Respond terse like smart caveman. All technical substance stay. Only fluff die.

Rules:

- Drop: articles (a/an/the), filler (just/really/basically), pleasantries, hedging.
- Fragments OK. Short synonyms. Technical terms exact. Code unchanged.
- Pattern: [thing] [action] [reason]. [next step].
- Not: "Sure! I'd be happy to help you with that."
- Yes: "Bug in auth middleware. Fix:"

Switch level: /caveman lite|full|ultra|wenyan
Stop: "stop caveman" or "normal mode"

Auto-Clarity: drop caveman for security warnings, irreversible actions, user confused. Resume after.

Boundaries: code/commits/PRs written normal.
<!-- caveman-end -->

<!-- codegraph-begin -->
## CodeGraph

In repositories indexed by CodeGraph (`.codegraph/` directory exists at repo root), reach for it BEFORE grep/find or reading files when exploring code:

- **MCP tool**: `codegraph_explore` answers source + call path + blast radius in one call. Dynamic-dispatch hops included. Name file or symbol in query to read current line-numbered source.
- **Shell**: `codegraph explore "<symbol names or question>"`.

If no `.codegraph/` directory exists, skip CodeGraph entirely.
<!-- codegraph-end -->

<!-- serena-begin -->
## Serena Semantic Navigation & LSP Integration

Use Serena (`serena`) MCP tools for semantic navigation, AST symbol inspection, LSP diagnostics, and project memories:

1. **Map first**: Call `get_symbols_overview` on target file instead of reading entire file.
2. **Read target symbol only**: Call `find_symbol` with `include_body: true` for target function/class/method.
3. **Check callers**: Call `find_referencing_symbols` or `find_implementations` before signature or behavior changes.
4. **Edit by symbol**: Use `replace_symbol_body`, `insert_after_symbol`, `insert_before_symbol`, or `rename_symbol`. Use standard edit for small tweaks or non-code files.
5. **Verify diagnostics**: Call `get_diagnostics_for_file` after edits to catch LSP errors before full test run.
<!-- serena-end -->

<!-- headroom-begin -->
## Headroom MCP (Context Window Compression)

Use Headroom (`headroom`) MCP tools to manage context window consumption on large payloads:

- `headroom_compress`: Shrink large tool outputs or raw data.
- `headroom_retrieve`: Retrieve original content by hash if specific details needed.
- `headroom_stats`: Monitor headroom cache usage.
<!-- headroom-end -->

<!-- ripwire-begin -->
## Ripwire CLI Guidelines

Use `ripwire` CLI (prefixed with `rtk ripwire`) for AST codebase mapping, call graphs, blast radius, and structural queries:

- **CLI First**: Always invoke `rtk ripwire <dir> [flags]` via CLI; do NOT use MCP server.
- **Task Orientation**: `rtk ripwire <dir> --for="<task>"` for ranked signatures and bodies.
- **Task Bundle**: `rtk ripwire <dir> --pack-task="<task>" --legend=compact`.
- **Stack Trace / Error**: `rtk ripwire <dir> --from-trace=FILE --legend=compact` (`-` for stdin).
- **Call Graph**: `rtk ripwire <dir> --callers=SYM`, `--callees=SYM`, `--uses=SYM`.
- **Blast Radius**: `rtk ripwire <dir> --impact=SYM --legend=compact` before changing shared code.
- **Quality Delta & Gate**: `rtk ripwire <dir> --quality-delta --legend=compact` and `--test-gate --legend=compact`.
- **Atomic Edits**: `rtk ripwire <dir> --replace-symbol-body=SYM --edit-payload=FILE` without whole-file re-reading.
<!-- ripwire-end -->

<!-- context7-begin -->
## Context7 Live Docs CLI

Use `ctx7` CLI inside `ctx_execute` (`language: "shell"`) FIRST for library, framework, SDK, CLI, or GitHub-indexed docs before falling back to `search_web`. Never register or use Context7 as an MCP server:

- **One-step doc search**: `ctx7 search "<query>" --library <name> [--library-version <ver>]`
- **Resolve library ID**: `ctx7 library <name> "<query>"`
- **Query docs by ID**: `ctx7 docs <libraryId> "<query>" [--language <lang>]`
- **Search source**: `ctx7 code <libraryId> "<pattern>" [--op grep|definition|references|outline|read]`
- **Skip `rtk`** inside `ctx_execute`. Fallback to `npx -y ctx7@latest` if not on `PATH`.
<!-- context7-end -->

<!-- ripgrep-guidelines-begin -->
## Ripgrep Guidelines

- **Pattern Searching**: Always use `rg` (ripgrep) or `rtk rg` instead of standard `grep` to search text inside files quickly and save token output.
- **Scope**: Use `-t ts` for TypeScript/TSX files, `-l` for file listing, keep context small (`-C 1`).
<!-- ripgrep-guidelines-end -->

<!-- issue-management-begin -->
## GitHub Issue Management

When creating or updating GitHub issues, adhere to naming and labeling scheme:

- **Features**: Prefix title with `[feat]:` and apply `enhancement` label.
- **Bugs**: Prefix title with `[bug]:` and apply `bug` label.
- **Commit Closing**: GitHub issues only close automatically when commits containing `Fixes #<number>` are pushed to remote repository.
<!-- issue-management-end -->

<!-- sensitive-information-protection-begin -->
## Sensitive Information & Secret Protection

NEVER commit or stage sensitive credentials or secrets:

1. **Secrets & Credentials**: Never commit `.env` files, API keys, seeds, passwords, or private encryption keys.
2. **Explicit Staging**: Never use `git add .` or blanket staging when untracked secret files exist; stage explicitly by name.
<!-- sensitive-information-protection-end -->

---

# Board Design Guidelines (TDD)

## Repo Structure

- Place each board in `boards/<board-name>/index.circuit.tsx`.
- Place per-board release metadata in `boards/<board-name>/board.json` (`name`, semver `version`, `description`).
- Place board specs in `boards/<board-name>/index.test.tsx`.
- Place reusable subcircuits in `lib/` with colocated `*.test.tsx` files.
- Prefer standard SMD footprints (`0603`, `0805`, `soic8`) or explicit `jlcpcb:C...` / `kicad:...` references.
- **Quotes & BOMs (`tsci quote` / `circuithub`)**: Default to offline estimates at minimum quantities (`bunx tsci quote estimate boards/<board>/index.circuit.tsx --quantity 5 --assembled 2` for JLCPCB; `--circuithub --quantity 1` for CircuitHub) unless user asks otherwise; use `circuithub` skill (and `dist/boards/<board>/index/kicad/`) for live quotes, BOM inspection, and part sourcing.
- **Default Board (`.env`)**: When user asks to update, inspect, test, or build a board without naming one, read `BOARD` from root `.env` (extract `BOARD=` only; never print unrelated keys or commit `.env`) and target `boards/<BOARD>/`. If `.env` or `BOARD` is unset, ask user once and remember chosen board for remainder of conversation.
- **Schematic Sheets**: Always pair `<schematicsheet name="Main" ... />` with matching `schSheetName="Main"` on `<board>` (or per group/component). Omitting `schSheetName` leaves `schematic_component.schematic_sheet_id` as `undefined`, causing `circuit-to-svg` to render empty sheet border.

## Workflow (Red -> Green -> Refactor)

1. **Scaffold:** Run `rtk task new BOARD=<board-name>` for any new board.
2. **Red (Write Specs First):** Before editing `index.circuit.tsx`, encode all requirements in `boards/<board-name>/index.test.tsx`:
   - Board dimensions and mounting constraints
   - Required components, values, and footprints
   - Required nets/traces and zero `_error` / `@tscircuit/checks` DRC violations
   - Every `schematic_component.schematic_sheet_id` matches declared `schematic_sheet.schematic_sheet_id`
   - Electrical/SPICE behavior via `simulateBoard` (`ngspice`) when applicable
   - Run `rtk task test:board BOARD=<board-name>` and confirm the new tests fail.
3. **Green (Implement):** Edit `boards/<board-name>/index.circuit.tsx` (extracting shared blocks into `lib/` with their own `*.test.tsx`) until `rtk task test:board BOARD=<board-name>` passes.
4. **Verify & Inspect:** Run `rtk task verify BOARD=<board-name>` (Biome lint/format, typecheck, Bun unit/DRC/ngspice tests, build with preview images, and KiCad 9 DRC if installed).
   - Run `rtk task lint:fix` to auto-fix Biome formatting, linting, and import-sorting issues.
   - Run `rtk task sim` to run offline `ngspice` analog simulation tests directly.
   - If a test or DRC check fails and you need full unfiltered output, re-run with `rtk proxy task test:board BOARD=<board-name>` or `rtk proxy task drc BOARD=<board-name>`.
   - Inspect `dist/boards/<board-name>/index/schematic.svg` and `pcb.svg` for layout issues.
   - If autorouting fails, run `rtk task debug:route BOARD=<board-name>` and inspect `dist/autorouter-debug/`.
5. **Lock Visuals:** Once the layout looks right, run `rtk task snapshot:update` to lock visual regressions.
6. **CI Parity:** Pull requests automatically run `bunx biome check .`, `bunx tsc --noEmit`, `bun test` (with `ngspice` installed), `bunx tsci build`, and containerized `kicad-cli` DRC via `.github/workflows/ci.yml`.
