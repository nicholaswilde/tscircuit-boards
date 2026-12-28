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

    expect(byName.J_BAT).toMatchObject({
      ftype: "simple_connector",
      standard: "jst_ph",
      manufacturer_part_number: "S2B-PH-K-S(LF)(SN)",
      supplier_part_numbers: { jlcpcb: ["C173752"] },
    });
    expect(byName.SW1).toMatchObject({ ftype: "simple_switch" });
    expect(byName.U1).toMatchObject({ ftype: "simple_chip" });
    expect(byName.J_XIAO_BAT).toMatchObject({ ftype: "simple_pin_header" });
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

  test("defines required VBAT and GND nets", async () => {
    const { json } = await renderCircuit(<Board />);
    const netNames = json
      .filter((el) => el.type === "source_net")
      .map((el) => el.name);

    expect(netNames).toContain("VBAT");
    expect(netNames).toContain("GND");
  });

  test("connects all required battery, MCU, MOSFET gate, and LED garland traces", async () => {
    const { json, traces } = await renderCircuit(<Board />);
    expect(traces.length).toBeGreaterThanOrEqual(14);

    const vbat = getNetId(json, "VBAT");
    const gnd = getNetId(json, "GND");
    const port = (comp: string, pin: string) => getPortId(json, comp, pin);

    // Battery input & switch
    expect(
      areConnected(json, port("J_BAT", "BAT_RAW"), port("SW1", "pin1")),
    ).toBe(true);
    expect(areConnected(json, port("SW1", "pin2"), vbat)).toBe(true);

    // VBAT rail to XIAO BAT+ and LED series resistor R3 -> J_LED+
    expect(areConnected(json, vbat, port("J_XIAO_BAT", "BAT_POS"))).toBe(true);
    expect(areConnected(json, vbat, port("R3", "pin1"))).toBe(true);
    expect(
      areConnected(json, port("R3", "pin2"), port("J_LED", "LED_POS")),
    ).toBe(true);

    // Gate drive: U1.D0_GPIO0 -> R1 -> Q1.gate + R2.pin1
    expect(areConnected(json, port("U1", "D0_GPIO0"), port("R1", "pin1"))).toBe(
      true,
    );
    expect(areConnected(json, port("R1", "pin2"), port("Q1", "gate"))).toBe(
      true,
    );
    expect(areConnected(json, port("R1", "pin2"), port("R2", "pin1"))).toBe(
      true,
    );

    // Low-side switching: J_LED.LED_NEG -> Q1.drain
    expect(
      areConnected(json, port("J_LED", "LED_NEG"), port("Q1", "drain")),
    ).toBe(true);

    // Ground ties
    expect(areConnected(json, port("J_BAT", "GND"), gnd)).toBe(true);
    expect(areConnected(json, port("U1", "GND"), gnd)).toBe(true);
    expect(areConnected(json, port("J_XIAO_BAT", "BAT_NEG"), gnd)).toBe(true);
    expect(areConnected(json, port("R2", "pin2"), gnd)).toBe(true);
    expect(areConnected(json, port("Q1", "source"), gnd)).toBe(true);
  });
});
