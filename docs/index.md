# :electric_plug: tscircuit Boards

TDD-driven PCB and schematic designs built with [tscircuit](https://tscircuit.com/), tested with Bun, `@tscircuit/checks`, and local `ngspice`, linted with Biome, automated with [Taskfile](https://taskfile.dev/), and validated on PRs via GitHub Actions and KiCad 9 DRC.

## :sparkles: Features

- **TDD Board Specs:** Assert board dimensions, BOM values/footprints, traces, and zero DRC errors before routing.
- **Automated Quality Gates:** Biome linting/formatting, TypeScript typechecking, Bun tests, `ngspice` SPICE simulation, preview image builds, and KiCad 9 DRC in CI.
- **Visual Regression Baselines:** Snapshot testing via `tsci snapshot` to catch unintended layout drift.
- **Reusable Subcircuits:** Shared power and circuit blocks under `lib/` with colocated tests.

## :bulb: Boards

| Board                                                            | Dimensions  | Version | Description                                                                          |
| ---------------------------------------------------------------- | ----------- | ------- | ------------------------------------------------------------------------------------ |
| [Zigbee Garland Controller](boards/zigbee-garland-controller.md) | 45mm x 35mm | `0.1.0` | Battery-powered Seeed Studio XIAO ESP32-C6 + AO3400A low-side LED garland controller |
| [Example LED](boards/example-led.md)                             | 20mm x 15mm | `0.1.0` | Minimal 5V LED and 330 ohm resistor example board with `ngspice` bias verification   |

Each board page includes tabbed static previews (PCB, Schematic, 3D) and an embedded interactive tscircuit viewer (pan/zoom schematic, PCB, 3D, and BOM).

You can also browse all boards together in the [full interactive viewer](viewer/index.html).

## :file_folder: Repository Structure

```text
boards/<board-name>/
  board.json          # Per-board release manifest (name, semver version, description)
  index.circuit.tsx   # Board entrypoint
  index.test.tsx      # Board dimensions, BOM, net, and DRC specs
docs/                 # Zensical documentation site with per-board pages
lib/                  # Reusable subcircuits and colocated *.test.tsx
scripts/              # Release & docs-asset automation scripts
test/helpers.ts       # Shared renderCircuit + @tscircuit/checks test harness
__snapshots__/        # Visual regression baselines
```

## :rocket: Quick Start

Copy `.env.example` to `.env` to set the active `BOARD` (defaults to `zigbee-garland-controller`) and `PORT` so single-board commands work without passing `BOARD=<name>` every time. Edit `.env` to switch boards, or override inline with `BOARD=<name>`.

```bash
cp .env.example .env
task setup
task dev
# Or override for a single run:
task dev BOARD=example-led
# Or serve this documentation site locally:
task docs:serve
```

See [Workflow](workflow.md) for the full TDD workflow, task reference, and CI quality gates.
