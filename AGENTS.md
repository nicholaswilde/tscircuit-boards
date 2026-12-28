# Board Design Guidelines (TDD)

## Shell Execution (RTK)
- Always prefix shell commands with `rtk` to minimize token usage (e.g., `rtk task ...`, `rtk git status`, `rtk ls boards/`).
- Use `rtk proxy <cmd>` only when raw, unfiltered output is required to diagnose a failing test, DRC violation, or autorouter error.

## Context-Mode Routing
- Use `context-mode` MCP tools (`ServerName: "context-mode_context-mode"`) to derive answers in-sandbox rather than dumping large outputs into context.

## Repo Structure
- Place each board in `boards/<board-name>/index.circuit.tsx`.
- Place board specs in `boards/<board-name>/index.test.tsx`.
- Place reusable subcircuits in `lib/` with colocated `*.test.tsx` files.
- Prefer standard SMD footprints (`0603`, `0805`, `soic8`) or explicit `jlcpcb:C...` / `kicad:...` references.

## Workflow (Red -> Green -> Refactor)
1. **Scaffold:** Run `rtk task new BOARD=<board-name>` for any new board.
2. **Red (Write Specs First):** Before editing `index.circuit.tsx`, encode all requirements in `boards/<board-name>/index.test.tsx`:
   - Board dimensions and mounting constraints
   - Required components, values, and footprints
   - Required nets/traces and zero `_error` / `@tscircuit/checks` DRC violations
   - Run `rtk task test:board BOARD=<board-name>` and confirm the new tests fail.
3. **Green (Implement):** Edit `boards/<board-name>/index.circuit.tsx` (extracting shared blocks into `lib/` with their own `*.test.tsx`) until `rtk task test:board BOARD=<board-name>` passes.
4. **Verify & Inspect:** Run `rtk task verify BOARD=<board-name>` (typecheck, tests, build with preview images, and KiCad DRC if installed).
   - If a test or DRC check fails and you need full unfiltered output, re-run with `rtk proxy task test:board BOARD=<board-name>` or `rtk proxy task drc BOARD=<board-name>`.
   - Inspect `dist/boards/<board-name>/index/schematic.svg` and `pcb.svg` for layout issues.
   - If autorouting fails, run `rtk task debug:route BOARD=<board-name>` and inspect `dist/autorouter-debug/`.
5. **Lock Visuals:** Once the layout looks right, run `rtk task snapshot:update` to lock visual regressions.
6. **CI Parity:** Pull requests automatically run `bunx tsc --noEmit`, `bun test`, `bunx tsci build`, and containerized `kicad-cli` DRC via `.github/workflows/ci.yml`.
