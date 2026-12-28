import { describe, expect, test } from "bun:test";
import { renderCircuit } from "../../test/helpers";
import Board from "./index.circuit";

type CircuitJson = Awaited<ReturnType<typeof renderCircuit>>["json"];

function getPortId(json: CircuitJson, componentName: string, portName: string) {
  const comp = json.find(
    (el) => el.type === "source_component" && el.name === componentName,
  );
  if (comp?.type !== "source_component") return undefined;

  const port = json.find(
    (el) =>
      el.type === "source_port" &&
      el.source_component_id === comp.source_component_id &&
      (el.name === portName || el.port_hints?.includes(portName)),
  );
  return port && port.type === "source_port" ? port.source_port_id : undefined;
}

function getNetId(json: CircuitJson, netName: string) {
  const net = json.find(
    (el) => el.type === "source_net" && el.name === netName,
  );
  return net && net.type === "source_net" ? net.source_net_id : undefined;
}

function getHeaderPads(json: CircuitJson, componentName: string) {
  const comp = json.find(
    (el) => el.type === "source_component" && el.name === componentName,
  );
  if (comp?.type !== "source_component") return [];

  const pcbComp = json.find(
    (el) =>
      el.type === "pcb_component" &&
      el.source_component_id === comp.source_component_id,
  );
  if (pcbComp?.type !== "pcb_component") return [];

  return json
    .filter(
      (el): el is Extract<CircuitJson[number], { type: "pcb_plated_hole" }> =>
        el.type === "pcb_plated_hole" &&
        el.pcb_component_id === pcbComp.pcb_component_id,
    )
    .map((hole) => {
      const pinHint = hole.port_hints?.find((h) => /^\d+$/.test(h));
      return { pin: Number(pinHint), x: hole.x, y: hole.y };
    })
    .filter((p) => Number.isFinite(p.pin))
    .sort((a, b) => a.pin - b.pin);
}

function areConnected(json: CircuitJson, a?: string, b?: string) {
  if (!a || !b) return false;
  if (a === b) return true;

  const adj = new Map<string, Set<string>>();
  const addEdge = (u: string, v: string) => {
    let set = adj.get(u);
    if (!set) {
      set = new Set();
      adj.set(u, set);
    }
    set.add(v);
  };

  for (const el of json) {
    if (el.type !== "source_trace") continue;
    const nodes = [
      ...el.connected_source_port_ids,
      ...el.connected_source_net_ids,
    ];
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const u = nodes[i];
        const v = nodes[j];
        if (u && v) {
          addEdge(u, v);
          addEdge(v, u);
        }
      }
    }
  }

  const visited = new Set<string>([a]);
  const queue = [a];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (!cur) continue;
    for (const next of adj.get(cur) ?? []) {
      if (next === b) return true;
      if (!visited.has(next)) {
        visited.add(next);
        queue.push(next);
      }
    }
  }
  return false;
}

describe("zigbee-garland-controller board", () => {
  test("compiles with zero circuit errors and passes DRC checks", async () => {
    const { errors, drcErrors } = await renderCircuit(<Board />);
    expect(errors).toEqual([]);
    expect(drcErrors).toEqual([]);
  });

  test("meets board dimension constraints (45mm x 35mm)", async () => {
    const { board } = await renderCircuit(<Board />);
    expect(board).toBeDefined();
    expect(board?.width).toBe(45);
    expect(board?.height).toBe(35);
  });

  test("contains required BOM components and values", async () => {
    const { components } = await renderCircuit(<Board />);
    const byName = Object.fromEntries(components.map((c) => [c.name, c]));

    // Replaced soldered XIAO chip and battery pigtail header
    expect(byName.U1).toBeUndefined();
    expect(byName.J_XIAO_BAT).toBeUndefined();

    // Battery input & switch
    expect(byName.J_BAT).toMatchObject({
      ftype: "simple_connector",
      standard: "jst_ph",
      manufacturer_part_number: "S2B-PH-K-S(LF)(SN)",
      supplier_part_numbers: { jlcpcb: ["C173752"] },
    });
    expect(byName.SW1).toMatchObject({ ftype: "simple_switch" });

    // Removable female headers for Seeed Studio XIAO ESP32-C6
    expect(byName.J_XIAO_L).toMatchObject({
      ftype: "simple_pin_header",
      gender: "female",
    });
    expect(byName.J_XIAO_R).toMatchObject({
      ftype: "simple_pin_header",
      gender: "female",
    });

    // Onboard LiPo charger (MCP73831T-2ACI/OT)
    expect(byName.U_CHG).toMatchObject({
      ftype: "simple_chip",
      manufacturer_part_number: "MCP73831T-2ACI/OT",
      supplier_part_numbers: { jlcpcb: ["C424093"] },
    });
    expect(byName.R_PROG).toMatchObject({
      ftype: "simple_resistor",
      resistance: 4700,
    });
    expect(byName.C_CHG_IN?.ftype).toBe("simple_capacitor");
    if (byName.C_CHG_IN?.ftype === "simple_capacitor") {
      expect(byName.C_CHG_IN.capacitance).toBeCloseTo(4.7e-6, 9);
    }
    expect(byName.C_CHG_BAT?.ftype).toBe("simple_capacitor");
    if (byName.C_CHG_BAT?.ftype === "simple_capacitor") {
      expect(byName.C_CHG_BAT.capacitance).toBeCloseTo(4.7e-6, 9);
    }

    // Power-path load sharing (silicon diode + P-MOSFET)
    expect(byName.D1).toMatchObject({
      ftype: "simple_diode",
      manufacturer_part_number: "M7",
      supplier_part_numbers: { jlcpcb: ["C95872"] },
    });
    expect(byName.Q2).toMatchObject({
      ftype: "simple_mosfet",
      manufacturer_part_number: "AO3401A",
      supplier_part_numbers: { jlcpcb: ["C15127"] },
    });
    expect(byName.R_USB_PD).toMatchObject({
      ftype: "simple_resistor",
      resistance: 10000,
    });

    // Battery-mode 3.3V LDO & USB disable inverter
    expect(byName.U_LDO).toMatchObject({
      ftype: "simple_chip",
      manufacturer_part_number: "RT9013-33GB",
      supplier_part_numbers: { jlcpcb: ["C47773"] },
    });
    expect(byName.Q3).toMatchObject({
      ftype: "simple_mosfet",
      manufacturer_part_number: "2N7002",
      supplier_part_numbers: { jlcpcb: ["C8545"] },
    });
    expect(byName.R_EN_PU).toMatchObject({
      ftype: "simple_resistor",
      resistance: 100000,
    });
    expect(byName.C_LDO_IN?.ftype).toBe("simple_capacitor");
    if (byName.C_LDO_IN?.ftype === "simple_capacitor") {
      expect(byName.C_LDO_IN.capacitance).toBeCloseTo(1e-6, 9);
    }
    expect(byName.C_LDO_OUT?.ftype).toBe("simple_capacitor");
    if (byName.C_LDO_OUT?.ftype === "simple_capacitor") {
      expect(byName.C_LDO_OUT.capacitance).toBeCloseTo(10e-6, 9);
    }

    // LED garland driver
    expect(byName.R1).toMatchObject({
      ftype: "simple_resistor",
      resistance: 220,
    });
    expect(byName.R2).toMatchObject({
      ftype: "simple_resistor",
      resistance: 10000,
    });
    expect(byName.R3).toMatchObject({
      ftype: "simple_resistor",
      resistance: 4.7,
    });
    expect(byName.Q1).toMatchObject({ ftype: "simple_mosfet" });
    expect(byName.J_LED).toMatchObject({ ftype: "simple_pin_header" });
  });

  test("orients J_BAT JST-PH connector side-entry from left edge with 3D model", async () => {
    const { json, components } = await renderCircuit(<Board />);
    const jBat = components.find((c) => c.name === "J_BAT");
    expect(jBat).toBeDefined();

    const pcbComp = json.find(
      (el) =>
        el.type === "pcb_component" &&
        el.source_component_id === jBat?.source_component_id,
    );
    expect(pcbComp?.type).toBe("pcb_component");
    if (pcbComp?.type === "pcb_component") {
      expect(pcbComp.insertion_direction).toBe("from_left");
    }

    const cadComp = json.find(
      (el) =>
        el.type === "cad_component" &&
        el.source_component_id === jBat?.source_component_id,
    );
    expect(cadComp?.type).toBe("cad_component");
    if (cadComp?.type === "cad_component") {
      expect(cadComp.model_step_url).toContain(
        "JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal.step",
      );
      expect(cadComp.model_wrl_url).toContain(
        "JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal.wrl",
      );
    }
  });

  test("places XIAO female headers at 15.24mm row spacing and 2.54mm pitch with 3D models", async () => {
    const { json, components } = await renderCircuit(<Board />);

    for (const name of ["J_XIAO_L", "J_XIAO_R"]) {
      const header = components.find((c) => c.name === name);
      expect(header).toBeDefined();
      const cadComp = json.find(
        (el) =>
          el.type === "cad_component" &&
          el.source_component_id === header?.source_component_id,
      );
      expect(cadComp?.type).toBe("cad_component");
      if (cadComp?.type === "cad_component") {
        expect(cadComp.model_step_url).toContain(
          "PinSocket_1x07_P2.54mm_Vertical.step",
        );
        expect(cadComp.model_wrl_url).toContain(
          "PinSocket_1x07_P2.54mm_Vertical.wrl",
        );
      }
    }

    const leftPads = getHeaderPads(json, "J_XIAO_L");
    const rightPads = getHeaderPads(json, "J_XIAO_R");
    expect(leftPads).toHaveLength(7);
    expect(rightPads).toHaveLength(7);

    for (let i = 0; i < 6; i++) {
      const lCur = leftPads[i];
      const lNext = leftPads[i + 1];
      const rCur = rightPads[i];
      const rNext = rightPads[i + 1];
      expect(lCur && lNext && rCur && rNext).toBeTruthy();
      if (lCur && lNext && rCur && rNext) {
        expect(lCur.y - lNext.y).toBeCloseTo(2.54, 2);
        expect(rCur.y - rNext.y).toBeCloseTo(2.54, 2);
      }
    }

    for (let i = 0; i < 7; i++) {
      const lPad = leftPads[i];
      const rPad = rightPads[i];
      expect(lPad && rPad).toBeTruthy();
      if (lPad && rPad) {
        expect(rPad.x - lPad.x).toBeCloseTo(15.24, 2);
        expect(Math.abs(rPad.y - lPad.y)).toBeLessThan(0.01);
      }
    }
  });

  test("defines required VUSB, VBAT, VSYS, V3V3, and GND nets", async () => {
    const { json } = await renderCircuit(<Board />);
    const netNames = json
      .filter((el) => el.type === "source_net")
      .map((el) => el.name);

    expect(netNames).toContain("VUSB");
    expect(netNames).toContain("VBAT");
    expect(netNames).toContain("VSYS");
    expect(netNames).toContain("V3V3");
    expect(netNames).toContain("GND");
  });

  test("connects battery, charger, power-path, 3.3V LDO, XIAO headers, and LED driver with proper rail isolation", async () => {
    const { json } = await renderCircuit(<Board />);

    const vusb = getNetId(json, "VUSB");
    const vbat = getNetId(json, "VBAT");
    const vsys = getNetId(json, "VSYS");
    const v3v3 = getNetId(json, "V3V3");
    const gnd = getNetId(json, "GND");
    const port = (comp: string, pin: string) => getPortId(json, comp, pin);

    // Battery input & disconnect switch
    expect(
      areConnected(json, port("J_BAT", "BAT_RAW"), port("SW1", "pin1")),
    ).toBe(true);
    expect(areConnected(json, port("SW1", "pin2"), vbat)).toBe(true);
    expect(areConnected(json, port("J_BAT", "GND"), gnd)).toBe(true);

    // XIAO female header power & signal pins
    expect(areConnected(json, port("J_XIAO_R", "5V"), vusb)).toBe(true);
    expect(areConnected(json, port("J_XIAO_R", "GND"), gnd)).toBe(true);
    expect(areConnected(json, port("J_XIAO_R", "3V3"), v3v3)).toBe(true);
    expect(
      areConnected(json, port("J_XIAO_L", "D0_GPIO0"), port("R1", "pin1")),
    ).toBe(true);

    // LiPo charger (MCP73831T-2ACI/OT)
    expect(areConnected(json, port("U_CHG", "VDD"), vusb)).toBe(true);
    expect(areConnected(json, port("U_CHG", "VSS"), gnd)).toBe(true);
    expect(areConnected(json, port("U_CHG", "VBAT"), vbat)).toBe(true);
    expect(
      areConnected(json, port("U_CHG", "PROG"), port("R_PROG", "pin1")),
    ).toBe(true);
    expect(areConnected(json, port("R_PROG", "pin2"), gnd)).toBe(true);
    expect(areConnected(json, port("C_CHG_IN", "pin1"), vusb)).toBe(true);
    expect(areConnected(json, port("C_CHG_IN", "pin2"), gnd)).toBe(true);
    expect(areConnected(json, port("C_CHG_BAT", "pin1"), vbat)).toBe(true);
    expect(areConnected(json, port("C_CHG_BAT", "pin2"), gnd)).toBe(true);

    // Power-path load sharing: D1 (M7) + Q2 (AO3401A, drain=VBAT, source=VSYS)
    expect(areConnected(json, port("D1", "anode"), vusb)).toBe(true);
    expect(areConnected(json, port("D1", "cathode"), vsys)).toBe(true);
    expect(areConnected(json, port("Q2", "gate"), vusb)).toBe(true);
    expect(areConnected(json, port("Q2", "drain"), vbat)).toBe(true);
    expect(areConnected(json, port("Q2", "source"), vsys)).toBe(true);
    expect(areConnected(json, port("R_USB_PD", "pin1"), vusb)).toBe(true);
    expect(areConnected(json, port("R_USB_PD", "pin2"), gnd)).toBe(true);

    // Battery-mode 3.3V LDO & USB disable inverter
    expect(areConnected(json, port("U_LDO", "VIN"), vsys)).toBe(true);
    expect(areConnected(json, port("U_LDO", "GND"), gnd)).toBe(true);
    expect(areConnected(json, port("U_LDO", "VOUT"), v3v3)).toBe(true);
    expect(areConnected(json, port("U_LDO", "EN"), port("Q3", "drain"))).toBe(
      true,
    );
    expect(
      areConnected(json, port("U_LDO", "EN"), port("R_EN_PU", "pin2")),
    ).toBe(true);
    expect(areConnected(json, port("R_EN_PU", "pin1"), vsys)).toBe(true);
    expect(areConnected(json, port("Q3", "gate"), vusb)).toBe(true);
    expect(areConnected(json, port("Q3", "source"), gnd)).toBe(true);
    expect(areConnected(json, port("C_LDO_IN", "pin1"), vsys)).toBe(true);
    expect(areConnected(json, port("C_LDO_IN", "pin2"), gnd)).toBe(true);
    expect(areConnected(json, port("C_LDO_OUT", "pin1"), v3v3)).toBe(true);
    expect(areConnected(json, port("C_LDO_OUT", "pin2"), gnd)).toBe(true);

    // LED garland driver fed by VSYS
    expect(areConnected(json, vsys, port("R3", "pin1"))).toBe(true);
    expect(
      areConnected(json, port("R3", "pin2"), port("J_LED", "LED_POS")),
    ).toBe(true);
    expect(
      areConnected(json, port("J_LED", "LED_NEG"), port("Q1", "drain")),
    ).toBe(true);
    expect(areConnected(json, port("Q1", "source"), gnd)).toBe(true);
    expect(areConnected(json, port("R1", "pin2"), port("Q1", "gate"))).toBe(
      true,
    );
    expect(areConnected(json, port("R1", "pin2"), port("R2", "pin1"))).toBe(
      true,
    );
    expect(areConnected(json, port("R2", "pin2"), gnd)).toBe(true);

    // Rail isolation (negative assertions)
    expect(areConnected(json, vusb, vbat)).toBe(false);
    expect(areConnected(json, vusb, vsys)).toBe(false);
    expect(areConnected(json, vbat, vsys)).toBe(false);
  });
});
