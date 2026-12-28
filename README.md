# tscircuit-boards

TDD-driven PCB and schematic designs built with [tscircuit](https://tscircuit.com/), tested with Bun + `@tscircuit/checks`, automated with [Taskfile](https://taskfile.dev/), and validated on PRs via GitHub Actions + KiCad DRC.

## Quick Start

```bash
task setup
task dev BOARD=example-led
```

## Workflow (Red -> Green -> Refactor)

1. Scaffold a new board (creates `index.circuit.tsx` and a failing `index.test.tsx`):

   ```bash
   task new BOARD=my-board
   ```

2. Write board dimensions, BOM, and net assertions in `boards/my-board/index.test.tsx`.
3. Run tests in watch mode while implementing `index.circuit.tsx`:

   ```bash
   task test:watch BOARD=my-board
   ```

4. Run the full verification gate (typecheck, unit/DRC tests, build + preview images, and KiCad DRC if installed):

   ```bash
   task verify BOARD=my-board
   ```

5. Lock visual regression snapshots once the layout looks right:

   ```bash
   task snapshot:update
   ```
