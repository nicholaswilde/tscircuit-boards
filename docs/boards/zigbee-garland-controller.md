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

    <iframe class="board-viewer" src="../viewer/zigbee-garland-controller.html" title="Zigbee Garland Controller interactive viewer" loading="lazy"></iframe>

    [Open full-screen interactive viewer](../viewer/zigbee-garland-controller.html)

## :receipt: Bill of Materials

--8<-- "dist/boards/zigbee-garland-controller/index/bom.md"

[Download BOM (CSV)](../assets/boards/zigbee-garland-controller/bom.csv)

## :package: Source Files

- [index.circuit.tsx](https://github.com/nicholaswilde/tscircuit-boards/blob/main/boards/zigbee-garland-controller/index.circuit.tsx)
- [index.test.tsx](https://github.com/nicholaswilde/tscircuit-boards/blob/main/boards/zigbee-garland-controller/index.test.tsx)
- [board.json](https://github.com/nicholaswilde/tscircuit-boards/blob/main/boards/zigbee-garland-controller/board.json)
