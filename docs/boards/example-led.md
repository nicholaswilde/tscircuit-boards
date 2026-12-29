# :sparkles: Example LED

Minimal reference board driving a green 0603 LED through a 330 ohm current-limiting resistor from a 2-pin 2.54mm header, verified electrically with `ngspice`.

## :clipboard: Specifications

| Property   | Value                                                       |
| ---------- | ----------------------------------------------------------- |
| Dimensions | `20mm x 15mm`                                               |
| Version    | `0.1.0`                                                     |
| Header     | `J1`: 2-pin `2.54mm` pin header (`VCC`, `GND`)              |
| Resistor   | `R1`: `330ohm` (`0603`)                                     |
| LED        | `D1`: green LED (`0603`)                                    |
| Simulation | 5V DC bias voltage and current verified via local `ngspice` |

## :eyes: Diagrams

=== "PCB"

    ![Example LED PCB layout](../assets/boards/example-led/pcb.svg){ .board-diagram }

=== "Schematic"

    ![Example LED schematic](../assets/boards/example-led/schematic.svg){ .board-diagram }

=== "3D"

    ![Example LED 3D render](../assets/boards/example-led/3d.png){ .board-diagram }

=== "Interactive"

    <div class="board-viewer-frame">
      <div class="board-viewer-actions">
        <button type="button" class="md-button" data-board-viewer-fullscreen aria-pressed="false">Full page</button>
        <a class="md-button" href="../viewer/example-led.html" target="_blank" rel="noopener noreferrer">Open in new tab</a>
      </div>
      <iframe class="board-viewer" src="../viewer/example-led.html" title="Example LED interactive viewer" loading="lazy" allowfullscreen></iframe>
    </div>

## :receipt: Bill of Materials

--8<-- "dist/boards/example-led/index/bom.md"

[Download BOM (CSV)](../assets/boards/example-led/bom.csv)

## :package: Source Files

- [index.circuit.tsx](https://github.com/nicholaswilde/tscircuit-boards/blob/main/boards/example-led/index.circuit.tsx)
- [index.test.tsx](https://github.com/nicholaswilde/tscircuit-boards/blob/main/boards/example-led/index.test.tsx)
- [board.json](https://github.com/nicholaswilde/tscircuit-boards/blob/main/boards/example-led/board.json)
