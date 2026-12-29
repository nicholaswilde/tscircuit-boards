# :bulb: Zigbee Garland Controller

Battery-powered Seeed Studio XIAO ESP32-C6 + AO3400A low-side LED garland controller with onboard LiPo charging, power-path load sharing, and switched zero-drain battery voltage sensing.

!!! warning "Not Yet Prototyped"

    This board has **not** been prototyped or hardware-tested yet. Treat schematics, footprints, and layout as unverified until a physical revision is assembled and validated.

## :dart: Motivation

Created to replace the existing standalone battery packs on LED garlands and control them through Home Assistant over Zigbee while keeping power consumption low (using switched zero-drain battery voltage sensing and low-quiescent 3.3V regulation).

## :clipboard: Specifications

| Property         | Value                                                                        |
| ---------------- | ---------------------------------------------------------------------------- |
| Dimensions       | `45mm x 35mm`                                                                |
| Version          | `0.1.0`                                                                      |
| MCU socket       | Seeed Studio XIAO ESP32-C6 (removable 2x(1x7) female headers)                |
| LiPo charger     | `MCP73831T-2ACI/OT` (~213mA with 4.7k `PROG`, yellow Basic status LED)       |
| 3.3V LDO         | `RT9013-33GB` (USB-disabled via `AO3400A` inverter, `22uF` bulk decoupling)  |
| LED load switch  | `AO3400A` SOT-23 low-side MOSFET + `B5819W` flyback/ESD clamp across `J_LED` |
| LED current lim  | `2x 10Ω` 1206 in parallel (`R3A`/`R3B`, `5.0Ω` / `0.5W` total, Basic parts)  |
| Power-path       | `B5819W` Schottky diode + `AO3401A` P-MOSFET load sharing                    |
| Battery sense    | Switched zero-drain divider (`AO3401A` + `AO3400A`, `D2` enable -> `D1` ADC) |
| Switches         | `SW1` (`PZ254V-11-02P` 1x2 header) + `SW2` (`SK12D07VG4` custom footprint)   |
| Mounting         | 4x M3 NPTH corner holes (`3.2mm` drill, `6mm` standoff rings)                |
| Reverse polarity | `Q6` (`AO3401A` series P-MOSFET guard on `J_BAT`, Basic part)                |
| Copper pour / RF | Bottom `net.GND` pour + 2-layer XIAO ESP32-C6 ceramic antenna keepout        |
| Power/LED traces | `0.5mm–0.6mm` power nets and battery/LED paths                               |
| Silkscreen       | `J_BAT`/`J_LED` `+`/`-` polarity, `BAT SW` (`SW1`), `LED ON/OFF` (`SW2`)     |
| Schematic        | A4 sheet with 5 `<schematicsection>` blocks                                  |
| Simulation       | Power-path, LDO enable, switched ADC divider, and Q1 gate drive (`ngspice`)  |
| Pre-fab / CPL    | Datasheet-matched SOT-23/SOD-123 pads; audited JLCPCB CPL rotations (11 SMT) |
| Assembly         | SMT populated; THT connectors, switch, and headers marked DNP                |

!!! note "Through-Hole Components (DNP)"

    Through-hole connectors, switches, and headers (`J_BAT`, `SW1`, `SW2`, `J_XIAO_L`, `J_XIAO_R`, and `J_LED`) are marked DNP (do not place) and are intended to be purchased separately and manually soldered to keep prototype assembly costs low.

!!! note "Prototype Notes"

    - `MCP73831` `STAT` is a tri-state push-pull output referenced to 5V `VUSB`; do not wire it directly to a 3.3V ESP32-C6 GPIO. Switch to open-drain `MCP73832` or add a divider/clamp if Home Assistant charge sensing is added.
    - Measure XIAO `SGM6029` backfeed deep-sleep current on the `3V3` rail during first prototype bring-up.
    - `D1` (`B5819W`, SOD-123 ~1.15mm height) clears standard female headers beneath the XIAO module.

## :eyes: Diagrams

=== "PCB"

    ![Zigbee Garland Controller PCB layout](../assets/boards/zigbee-garland-controller/pcb.svg){ .board-diagram }

=== "Schematic"

    ![Zigbee Garland Controller schematic](../assets/boards/zigbee-garland-controller/schematic.svg){ .board-diagram }

=== "3D"

    ![Zigbee Garland Controller 3D render](../assets/boards/zigbee-garland-controller/3d.png){ .board-diagram }

=== "Interactive"

    <div class="board-viewer-frame">
      <div class="board-viewer-actions">
        <button type="button" class="md-button" data-board-viewer-fullscreen aria-pressed="false">Full page</button>
        <a class="md-button" href="../viewer/zigbee-garland-controller.html" target="_blank" rel="noopener noreferrer">Open in new tab</a>
      </div>
      <iframe class="board-viewer" src="../viewer/zigbee-garland-controller.html" title="Zigbee Garland Controller interactive viewer" loading="lazy" allowfullscreen></iframe>
    </div>

## :receipt: Bill of Materials

--8<-- "dist/boards/zigbee-garland-controller/index/bom.md"

[Download BOM (CSV)](../assets/boards/zigbee-garland-controller/bom.csv)

## :wrench: Pre-Fab PCBA & CPL Audit

All 11 polarized and multi-pin SMT components were audited against EasyEDA/JLCPCB metadata and cross-checked with `circuit-json-to-pnp-csv` (`supplier: "jlcpcb"`):

| Designator       | MPN                 | LCSC                                                                    | EasyEDA Package                     | PCB Rot | JLCPCB Offset |    CPL Rot |
| ---------------- | ------------------- | ----------------------------------------------------------------------- | ----------------------------------- | ------: | ------------: | ---------: |
| `U_CHG`          | `MCP73831T-2ACI/OT` | [`C424093`](https://jlcpcb.com/parts/componentSearch?searchTxt=C424093) | `SOT-23-5_L3.0-W1.7-P0.95-LS2.8-BL` |    `0°` |       `+270°` | **`270°`** |
| `U_LDO`          | `RT9013-33GB`       | [`C47773`](https://jlcpcb.com/parts/componentSearch?searchTxt=C47773)   | `SOT-23-5_L3.0-W1.7-P0.95-LS2.8-BL` |    `0°` |       `+270°` | **`270°`** |
| `Q1`, `Q3`, `Q5` | `AO3400A`           | [`C20917`](https://jlcpcb.com/parts/componentSearch?searchTxt=C20917)   | `SOT-23-3_L2.9-W1.3-P1.90-LS2.4-BR` |    `0°` |       `+180°` | **`180°`** |
| `Q2`, `Q4`       | `AO3401A`           | [`C15127`](https://jlcpcb.com/parts/componentSearch?searchTxt=C15127)   | `SOT-23_L2.9-W1.3-P1.90-LS2.4-BR`   |    `0°` |       `+180°` | **`180°`** |
| `Q6`             | `AO3401A`           | [`C15127`](https://jlcpcb.com/parts/componentSearch?searchTxt=C15127)   | `SOT-23_L2.9-W1.3-P1.90-LS2.4-BR`   |  `180°` |       `+180°` |   **`0°`** |
| `D1`             | `B5819W`            | [`C8598`](https://jlcpcb.com/parts/componentSearch?searchTxt=C8598)     | `SOD-123_L2.7-W1.6-LS3.7-RD-1`      |    `0°` |          `0°` |   **`0°`** |
| `D2`             | `B5819W`            | [`C8598`](https://jlcpcb.com/parts/componentSearch?searchTxt=C8598)     | `SOD-123_L2.7-W1.6-LS3.7-RD-1`      |  `180°` |          `0°` | **`180°`** |
| `LED_CHG`        | `KT-0805Y`          | [`C2296`](https://jlcpcb.com/parts/componentSearch?searchTxt=C2296)     | `LED0805-R-RD` (`pin1`=anode right) |    `0°` |       `+180°` | **`180°`** |

!!! warning "Do Not Upload Raw KiCad Position Files"

    Raw `kicad-cli pcb export pos` output emits `pcbRot` without JLCPCB zero-degree offsets. Generate the CPL using `circuit-json-to-pnp-csv` (`supplier: "jlcpcb"`, `requireSupplierRotation: true`) or apply the offsets above, and confirm every polarized/multi-pin part in JLCPCB's interactive 3D placement preview before ordering.

!!! note "Remaining `supplier_footprint_mismatch_warning` Items (23)"

    Updating `Q1`–`Q6` to `sot23_w2.4mm_p0.95mm_pl0.8mm_pw0.8mm` eliminated all 6 MOSFET warnings, and updating `D1`/`D2` to `sod123_p3.4mm_pl1.2mm_pw0.95mm` raised copper IoU from `0.7362` to `1.0000`. The remaining 23 warnings (`U_CHG`, `U_LDO`, `D1`, `D2`, `LED_CHG`, `R3A`/`R3B`, and 16x `0805` passives) all have copper IoU `>= 0.81` (`0.8107`–`1.0000`) and fire only because `@tscircuit/core`'s courtyard comparison uses a `1e-6 mm` rigid pin-center tolerance against EasyEDA's mil-quantized pad coordinates.

## :package: Source Files

- [index.circuit.tsx](https://github.com/nicholaswilde/tscircuit-boards/blob/main/boards/zigbee-garland-controller/index.circuit.tsx)
- [index.test.tsx](https://github.com/nicholaswilde/tscircuit-boards/blob/main/boards/zigbee-garland-controller/index.test.tsx)
- [board.json](https://github.com/nicholaswilde/tscircuit-boards/blob/main/boards/zigbee-garland-controller/board.json)
