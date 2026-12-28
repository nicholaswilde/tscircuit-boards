import { describe, expect, test } from "bun:test";
import { renderCircuit } from "../../test/helpers";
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
});
