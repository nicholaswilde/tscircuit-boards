# :electric_plug: tscircuit Boards :zap:

[![ci](https://img.shields.io/github/actions/workflow/status/nicholaswilde/tscircuit-boards/ci.yml?label=ci&style=for-the-badge&branch=main&logo=github-actions)](https://github.com/nicholaswilde/tscircuit-boards/actions/workflows/ci.yml)
[![docs](https://img.shields.io/badge/docs-zensical-blue?style=for-the-badge)](https://nicholaswilde.io/tscircuit-boards)
[![Coveralls](https://img.shields.io/coveralls/github/nicholaswilde/tscircuit-boards/main?style=for-the-badge&logo=coveralls)](https://coveralls.io/github/nicholaswilde/tscircuit-boards?branch=main)
[![task](https://img.shields.io/badge/Task-Enabled-brightgreen?style=for-the-badge&logo=task&logoColor=white)](https://taskfile.dev/#/)
[![license](https://img.shields.io/badge/License-Apache%202.0-blue?style=for-the-badge)](LICENSE)

TDD-driven PCB and schematic designs built with [tscircuit](https://tscircuit.com/), tested with Bun, `@tscircuit/checks`, and local `ngspice`, and validated in CI with KiCad 9 DRC.

---

## :rocket:&nbsp; TL;DR

### :gear:&nbsp; Quick Start

```bash
cp .env.example .env
task setup
task dev
task verify
task docs:serve
```

### :bulb:&nbsp; Boards

| Board                       | Size        | Docs                                                                                      | Source                                                                   |
| :-------------------------- | :---------- | :---------------------------------------------------------------------------------------- | :----------------------------------------------------------------------- |
| `example-led`               | 20mm × 15mm | [View board](https://nicholaswilde.io/tscircuit-boards/boards/example-led/)               | [`boards/example-led/`](boards/example-led/)                             |
| `zigbee-garland-controller` | 45mm × 35mm | [View board](https://nicholaswilde.io/tscircuit-boards/boards/zigbee-garland-controller/) | [`boards/zigbee-garland-controller/`](boards/zigbee-garland-controller/) |

---

## :book:&nbsp; Documentation

Interactive PCB, schematic, and 3D diagrams, TDD workflow, and full task reference are hosted on the [tscircuit-boards documentation site](https://nicholaswilde.io/tscircuit-boards). See [`llms.txt`](llms.txt) for AI agent indexing.

---

## :handshake: Contributing

See [Contributing](https://nicholaswilde.io/tscircuit-boards/workflow/#contributing).

---

## :balance_scale: License

​[Apache License 2.0](LICENSE)

---

## :writing_hand: Author

​This project was started in 2026 by [Nicholas Wilde][2].

[2]: <https://github.com/nicholaswilde/>
