# :electric_plug: tscircuit-boards

[![ci](https://img.shields.io/github/actions/workflow/status/nicholaswilde/tscircuit-boards/ci.yml?label=ci&style=for-the-badge&branch=main&logo=github-actions)](https://github.com/nicholaswilde/tscircuit-boards/actions/workflows/ci.yml)
[![task](https://img.shields.io/badge/Task-Enabled-brightgreen?style=for-the-badge&logo=task&logoColor=white)](https://taskfile.dev/#/)
[![license](https://img.shields.io/badge/License-Apache%202.0-blue?style=for-the-badge)](LICENSE)

TDD-driven PCB and schematic designs built with [tscircuit](https://tscircuit.com/), tested with Bun, `@tscircuit/checks`, and local `ngspice`, linted with Biome, automated with [Taskfile](https://taskfile.dev/), and validated on PRs via GitHub Actions and KiCad DRC.

## :sparkles: Features

- **TDD Board Specs:** Assert board dimensions, BOM values/footprints, traces, and zero DRC errors before routing.
- **Automated Quality Gates:** Biome linting/formatting, TypeScript typechecking, Bun tests, `ngspice` SPICE simulation, preview image builds, and KiCad 9 DRC in CI.
- **Visual Regression Baselines:** Snapshot testing via `tsci snapshot` to catch unintended layout drift.
- **Reusable Subcircuits:** Shared power and circuit blocks under `lib/` with colocated tests.

## :file_folder: Repository Structure

```text
boards/<board-name>/
  index.circuit.tsx   # Board entrypoint
  index.test.tsx      # Board dimensions, BOM, net, and DRC specs
lib/                  # Reusable subcircuits and colocated *.test.tsx
test/helpers.ts       # Shared renderCircuit + @tscircuit/checks test harness
__snapshots__/        # Visual regression baselines
```

## :rocket: Quick Start

Copy `.env.example` to `.env` to set the active `BOARD` (defaults to `zigbee-garland-controller`) so single-board commands work without passing `BOARD=<name>` every time. Edit `.env` to switch boards, or override per command with `BOARD=<name>`.

```bash
cp .env.example .env
task setup
task dev
# Or override for a single run:
task dev BOARD=example-led
```

## :hammer_and_wrench: Workflow (Red -> Green -> Refactor)

1. Scaffold a new board (creates `index.circuit.tsx` and a failing `index.test.tsx`):

   ```bash
   task new BOARD=my-board
   ```

2. Write board dimensions, BOM, and net assertions in `boards/my-board/index.test.tsx`.
3. Run tests in watch mode while implementing `index.circuit.tsx` (set `BOARD=my-board` in `.env` or pass inline):

   ```bash
   task test:watch [BOARD=my-board]
   ```

4. Auto-fix Biome formatting, linting, and import sorting if needed:

   ```bash
   task lint:fix
   ```

5. Run the full verification gate (Biome lint/format, typecheck, unit/DRC tests, build with preview images, and KiCad DRC if installed):

   ```bash
   task verify [BOARD=my-board]
   ```

6. Lock visual regression snapshots once the layout looks right:

   ```bash
   task snapshot:update
   ```

## :bulb: Boards

| Board                                                            | Size        | Description                                                                          |
| :--------------------------------------------------------------- | :---------- | :----------------------------------------------------------------------------------- |
| [`example-led`](boards/example-led/)                             | 20mm × 15mm | Minimal LED + 330 Ω resistor example with `ngspice` bias verification                |
| [`zigbee-garland-controller`](boards/zigbee-garland-controller/) | 45mm × 35mm | Battery-powered Seeed Studio XIAO ESP32-C6 + IRLZ44N low-side LED garland controller |

## :test_tube: Tasks

| Task                              | Description                                                                    |
| :-------------------------------- | :----------------------------------------------------------------------------- |
| `task setup`                      | Install Bun dependencies, sync `.agents/rules/`, and install `tscircuit` skill |
| `task new BOARD=<name>`           | Scaffold a new board with a Biome-clean failing TDD test                       |
| `task dev` / `task serve`         | Start local live preview server (`[BOARD=<name>] [PORT=<port>]`)               |
| `task lint`                       | Run Biome linter and formatter checks                                          |
| `task lint:fix`                   | Auto-fix Biome lint, format, and import-sorting issues                         |
| `task typecheck`                  | Run TypeScript typechecking (`tsc --noEmit`)                                   |
| `task test`                       | Run all board and library tests                                                |
| `task test:board [BOARD=<name>]`  | Run tests for a single board (defaults to `BOARD` in `.env`)                   |
| `task test:watch [BOARD=<name>]`  | Run tests in watch mode for TDD loops                                          |
| `task sim`                        | Run offline `ngspice` analog simulation verification tests                     |
| `task build`                      | Build all boards in `boards/`                                                  |
| `task build:board [BOARD=<name>]` | Build a single board with preview images                                       |
| `task debug:route [BOARD=<name>]` | Dump autorouter debug output for a single board                                |
| `task drc [BOARD=<name>]`         | Run KiCad DRC on an exported board (requires `kicad-cli`)                      |
| `task verify [BOARD=<name>]`      | Full gate: `lint` -> `typecheck` -> `test:board` -> `build:board` -> `drc`     |
| `task snapshot`                   | Verify visual regression snapshots                                             |
| `task snapshot:update`            | Update visual regression snapshot baselines                                    |

## :handshake: Contributing

Contributions are welcome! Open an issue or pull request, run `task verify BOARD=<name>` before submitting, and follow Conventional Commits.

## :balance_scale: License

​[Apache License 2.0](LICENSE)

## :writing_hand: Author

​This project was started in 2026 by [Nicholas Wilde][2].

[2]: <https://github.com/nicholaswilde/>
