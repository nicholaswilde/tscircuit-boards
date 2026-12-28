import { describe, expect, test } from "bun:test";
import {
  createLocalNgspiceEngine,
  isNgspiceAvailable,
  parseAsciiRaw,
} from "./ngspice";

describe("local ngspice engine", () => {
  test("ngspice binary is available on PATH", () => {
    expect(isNgspiceAvailable()).toBe(true);
  });

  test("parseAsciiRaw parses real transient and complex AC rawfiles", () => {
    const realRaw = [
      "Title: * transient test",
      "Flags: real",
      "No. Variables: 2",
      "No. Points: 2",
      "Variables:",
      "\t0\ttime\ttime",
      "\t1\tv(out)\tvoltage",
      "Values:",
      "0\t0.0e+00",
      "\t1.25e+00",
      "1\t1.0e-03",
      "\t3.30e+00",
    ].join("\n");

    const real = parseAsciiRaw(realRaw);
    expect(real.dataType).toBe("real");
    expect(real.numPoints).toBe(2);
    expect(real.variableNames).toEqual(["time", "v(out)"]);
    if (real.dataType === "real") {
      expect(real.data[1]?.values).toEqual([1.25, 3.3]);
    }

    const complexRaw = [
      "Title: * ac test",
      "Flags: complex",
      "No. Variables: 2",
      "No. Points: 1",
      "Variables:",
      "\t0\tfrequency\tfrequency",
      "\t1\tv(out)\tvoltage",
      "Values:",
      "0\t1.0e+03,0.0e+00",
      "\t0.5,-0.5",
    ].join("\n");

    const complex = parseAsciiRaw(complexRaw);
    expect(complex.dataType).toBe("complex");
    expect(complex.numPoints).toBe(1);
    if (complex.dataType === "complex") {
      expect(complex.data[1]?.values).toEqual([{ real: 0.5, img: -0.5 }]);
    }
  });

  test("createLocalNgspiceEngine rejects invalid SPICE netlist", async () => {
    const engine = createLocalNgspiceEngine();
    await expect(
      engine.simulate("* broken\nTHIS_IS_INVALID 1 2 3\n.END\n"),
    ).rejects.toThrow();
  });
});
