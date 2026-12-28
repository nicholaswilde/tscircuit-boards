import { describe, expect, test } from "bun:test";
import { renderCircuit, simulateBoard } from "../../test/helpers";
import Board from "./index.circuit";

describe("example-led board", () => {
  test("compiles with zero circuit errors and passes DRC checks", async () => {
    const { errors, drcErrors } = await renderCircuit(<Board />);
    expect(errors).toEqual([]);
    expect(drcErrors).toEqual([]);
  });

  test("meets board dimension constraints (20mm x 15mm)", async () => {
    const { board } = await renderCircuit(<Board />);
    expect(board).toBeDefined();
    expect(board?.width).toBe(20);
    expect(board?.height).toBe(15);
  });

  test("contains required BOM components and values", async () => {
    const { components } = await renderCircuit(<Board />);
    const byName = Object.fromEntries(components.map((c) => [c.name, c]));

    expect(byName.J1).toBeDefined();
    expect(byName.R1).toMatchObject({
      ftype: "simple_resistor",
      resistance: 330,
    });
    expect(byName.D1).toMatchObject({ ftype: "simple_led" });
  });

  test("routes all three required signal/power traces", async () => {
    const { traces } = await renderCircuit(<Board />);
    expect(traces.length).toBeGreaterThanOrEqual(3);
  });

  test("verifies 5V LED bias voltage and current via ngspice", async () => {
    const { errors, voltageByProbe } = await simulateBoard(
      <Board />,
      <>
        <voltagesource name="V_TB" voltage="5V" />
        <trace from=".V_TB > .pin1" to=".J1 > .pin1" />
        <trace from=".V_TB > .pin2" to=".J1 > .pin2" />
        <voltageprobe name="VP_VCC" connectsTo=".J1 > .pin1" />
        <voltageprobe name="VP_LED" connectsTo=".D1 > .anode" />
        <analogsimulation
          duration="2ms"
          timePerStep="0.5ms"
          spiceEngine="ngspice"
        />
      </>,
    );

    expect(errors).toEqual([]);
    const vcc = voltageByProbe.VP_VCC?.final ?? Number.NaN;
    const vLed = voltageByProbe.VP_LED?.final ?? Number.NaN;
    const ledCurrentMa = ((vcc - vLed) / 330) * 1000;

    expect(vcc).toBeCloseTo(5.0, 2);
    expect(vLed).toBeGreaterThan(1.8);
    expect(vLed).toBeLessThan(2.6);
    expect(ledCurrentMa).toBeGreaterThan(7);
    expect(ledCurrentMa).toBeLessThan(10);
  });
});
