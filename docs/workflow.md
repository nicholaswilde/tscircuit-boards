# :hammer_and_wrench: Workflow

All boards in this megarepo follow a Red -> Green -> Refactor TDD workflow.

## :repeat: Board Development Loop

1. Scaffold a new board directory (`board.json`, `index.circuit.tsx`, and failing `index.test.tsx`):

   ```bash
   task new BOARD=my-board
   ```

2. Encode requirements in `boards/my-board/index.test.tsx`:
   - Board dimensions and mounting hole constraints
   - Required components, values, footprints, and DNP flags
   - Required nets/traces and zero `_error` / `@tscircuit/checks` DRC violations
   - Electrical/SPICE behavior via `simulateBoard` (`ngspice`) when applicable
3. Run tests in watch mode while implementing `index.circuit.tsx`:

   ```bash
   task test:watch BOARD=my-board
   ```

4. Auto-fix Biome formatting, linting, and import sorting if needed:

   ```bash
   task lint:fix
   ```

5. Run the full verification gate (Biome, TypeScript, Bun tests, preview build, KiCad 9 DRC):

   ```bash
   task verify BOARD=my-board
   ```

6. Lock visual regression baselines once layout looks right:

   ```bash
   task snapshot:update
   ```

!!! warning "Schematic Sheet Binding"

    Declaring `<schematicsheet name="Main" ... />` without setting `schSheetName="Main"` on `<board>` (or per group/component) leaves every `schematic_component.schematic_sheet_id` as `undefined`, causing `circuit-to-svg` to render a blank sheet frame in `schematic.svg`.

    ```tsx
    <board width="45mm" height="35mm" schSheetName="Main">
      <schematicsheet name="Main" displayName="My Board" sheetIndex={0} />
      {/* components */}
    </board>
    ```

    Guard against regressions in `index.test.tsx` by asserting every `schematic_component` has `comp.schematic_sheet_id === sheet.schematic_sheet_id`.

## :gear: Task Reference

Requires [Task](https://taskfile.dev/) and [Bun](https://bun.sh/). Single-board tasks default to `BOARD` (and `PORT` for `task dev`) from `.env`; override inline with `BOARD=<name>`, `PORT=<port>`, or `BUMP=patch|minor|major|<ver>`.

| Task                                   | Description                                                                           |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| `task setup`                           | Install Bun dependencies, sync `.agents/rules/`, and install `tscircuit` skill        |
| `task new BOARD=<name>`                | Scaffold a new board with `board.json` and a Biome-clean failing TDD test             |
| `task dev`                             | Start local live preview server on `PORT` (alias: `task serve`)                       |
| `task lint`                            | Run Biome linter and formatter checks                                                 |
| `task lint:fix`                        | Auto-fix Biome lint, format, and import-sorting issues                                |
| `task typecheck`                       | Run TypeScript typechecking (`tsc --noEmit`)                                          |
| `task test`                            | Run all board, library, and manifest tests                                            |
| `task test:board BOARD=<name>`         | Run tests for a single board                                                          |
| `task test:watch BOARD=<name>`         | Run tests in watch mode for tight TDD loops                                           |
| `task sim`                             | Run offline `ngspice` analog simulation verification tests                            |
| `task build`                           | Build all boards in `boards/`                                                         |
| `task build:board BOARD=<name>`        | Build a single board with preview images                                              |
| `task debug:route BOARD=<name>`        | Dump autorouter debug output for a single board                                       |
| `task drc`                             | Run KiCad DRC on an exported board (requires `kicad-cli`)                             |
| `task verify BOARD=<name>`             | Full gate: lint -> typecheck -> test:board -> build:board -> drc                      |
| `task snapshot`                        | Verify visual regression SVG snapshots                                                |
| `task snapshot:update`                 | Update committed SVG snapshot baselines                                               |
| `task docs:assets`                     | Build all boards (`--all-images --site --use-cdn-javascript`) and prepare docs assets |
| `task docs:build`                      | Prepare docs assets and build static Zensical site in `site/`                         |
| `task docs:serve`                      | Prepare docs assets and serve Zensical site at `http://localhost:8000`                |
| `task release BOARD=<name> BUMP=patch` | Bump `board.json`, verify, tag `<board>/v<ver>`, and push atomically                  |
| `task release:summary BOARD=<name>`    | Generate scoped per-board release notes and update GitHub release in-place            |
| `task coverage`                        | Run tests and print coverage summary                                                  |
| `task coverage:report`                 | Run tests and generate `coverage/lcov.info` for Coveralls                             |
| `task coverage:upload`                 | Upload `coverage/lcov.info` to Coveralls (local token required)                       |
| `task clean`                           | Remove build, docs, and coverage artifacts                                            |

## :shield: Continuous Integration

- **CI (`.github/workflows/ci.yml`):** Runs Biome check, `tsc --noEmit`, `bun test` with `ngspice` and Coveralls LCOV upload, `bunx tsci build`, and containerized `kicad/kicad:9.0` DRC on every PR and push to `main`.
- **Docs (`.github/workflows/docs.yml`):** Generates static diagrams and per-board interactive viewers, builds the Zensical site, and deploys to GitHub Pages via separate `build` and `deploy` jobs.
- **Releases (`.github/workflows/release.yml`):** Triggered by `<board>/v<semver>` tags; validates, runs KiCad 9 DRC, exports fabrication artifacts, checksums, and publishes per-board GitHub Releases.

## :handshake: Contributing

Contributions are welcome! Open an issue or pull request, run `task verify BOARD=<name>` before submitting, and follow Conventional Commits.
