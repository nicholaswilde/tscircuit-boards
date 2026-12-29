import { beforeAll, describe, expect, test } from "bun:test";
import { renderCircuit, simulateBoard } from "../../test/helpers";
import boardMeta from "./board.json";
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
  let rendered: Awaited<ReturnType<typeof renderCircuit>>;

  beforeAll(async () => {
    rendered = await renderCircuit(<Board />);
  }, 60_000);

  test("compiles with zero circuit errors and passes DRC checks", () => {
    const { json, errors, drcErrors } = rendered;
    expect(errors).toEqual([]);
    expect(drcErrors).toEqual([]);
    const warningTypes = new Set([
      "source_unnamed_trace_warning",
      "source_pin_missing_trace_warning",
      "schematic_missing_sheet_warning",
      "schematic_element_outside_sheet_warning",
      "schematic_sheet_styling_warning",
    ]);
    expect(json.filter((el) => warningTypes.has(el.type))).toEqual([]);
    const sheet = json.find((el) => el.type === "schematic_sheet");
    expect(sheet).toBeDefined();
    const schComponents = json.filter(
      (el) => el.type === "schematic_component",
    );
    expect(schComponents.length).toBeGreaterThan(0);
    if (sheet && sheet.type === "schematic_sheet") {
      expect(sheet.sheet_size).toBe("a4");
      expect(sheet.sheet_width).toBe(297);
      expect(sheet.sheet_height).toBe(210);
      for (const comp of schComponents) {
        expect(comp.schematic_sheet_id).toBe(sheet.schematic_sheet_id);
      }
      const schTexts = json.filter(
        (el): el is Extract<CircuitJson[number], { type: "schematic_text" }> =>
          el.type === "schematic_text",
      );
      for (const section of [
        "Power/Charger",
        "Load Sharing & LDO",
        "Battery Sense",
        "XIAO",
        "LED Driver",
      ]) {
        const label = schTexts.find(
          (t) =>
            t.text === section &&
            t.schematic_sheet_id === sheet.schematic_sheet_id,
        );
        expect(label).toBeDefined();
      }
    }
  });

  test("meets board dimension constraints (45mm x 35mm)", () => {
    const { board } = rendered;
    expect(board).toBeDefined();
    expect(board?.width).toBe(45);
    expect(board?.height).toBe(35);
  });

  test("renders board title and version on top silkscreen clear of mounting holes", () => {
    const { json } = rendered;
    const texts = json.filter(
      (
        el,
      ): el is Extract<CircuitJson[number], { type: "pcb_silkscreen_text" }> =>
        el.type === "pcb_silkscreen_text",
    );
    const holes = [
      { x: -19, y: -14 },
      { x: -19, y: 14 },
      { x: 19, y: -14 },
      { x: 19, y: 14 },
    ];
    const standoffRadius = 3;

    for (const expectedText of [
      "Zigbee Garland Controller",
      `v${boardMeta.version}`,
    ]) {
      const match = texts.find(
        (t) => t.text === expectedText && t.layer === "top",
      );
      expect(match).toBeDefined();
      if (match) {
        expect(match.font_size).toBeGreaterThanOrEqual(0.8);
        expect(Math.abs(match.anchor_position.x)).toBeLessThanOrEqual(21);
        expect(Math.abs(match.anchor_position.y)).toBeLessThanOrEqual(16.5);
        for (const hole of holes) {
          expect(
            Math.hypot(
              match.anchor_position.x - hole.x,
              match.anchor_position.y - hole.y,
            ),
          ).toBeGreaterThanOrEqual(standoffRadius);
        }
      }
    }
  });

  test("places four M3 non-plated corner mounting holes with 3.5mm edge inset and 6mm standoff clearance", () => {
    const { json } = rendered;
    const expectedCorners = [
      { x: -19, y: -14 },
      { x: -19, y: 14 },
      { x: 19, y: -14 },
      { x: 19, y: 14 },
    ];
    const standoffRadius = 3;

    const holes = json
      .filter((el) => el.type === "pcb_hole")
      .sort((a, b) => a.x - b.x || a.y - b.y);
    expect(holes).toHaveLength(4);
    for (let i = 0; i < expectedCorners.length; i++) {
      const hole = holes[i];
      const expected = expectedCorners[i];
      expect(hole && expected).toBeTruthy();
      if (hole && expected) {
        expect(hole.hole_shape).toBe("circle");
        if (hole.hole_shape === "circle") {
          expect(hole.hole_diameter).toBeCloseTo(3.2, 2);
        }
        expect(hole.x).toBeCloseTo(expected.x, 2);
        expect(hole.y).toBeCloseTo(expected.y, 2);
      }
    }

    const silkscreenRings = json
      .filter(
        (
          el,
        ): el is Extract<
          CircuitJson[number],
          { type: "pcb_silkscreen_circle" }
        > => el.type === "pcb_silkscreen_circle",
      )
      .sort((a, b) => a.center.x - b.center.x || a.center.y - b.center.y);
    expect(silkscreenRings).toHaveLength(4);
    for (let i = 0; i < expectedCorners.length; i++) {
      const ring = silkscreenRings[i];
      const expected = expectedCorners[i];
      expect(ring && expected).toBeTruthy();
      if (ring && expected) {
        expect(ring.center.x).toBeCloseTo(expected.x, 2);
        expect(ring.center.y).toBeCloseTo(expected.y, 2);
        expect(ring.radius).toBeCloseTo(standoffRadius, 2);
      }
    }

    for (const corner of expectedCorners) {
      for (const el of json) {
        if (el.type === "pcb_trace") {
          for (const pt of el.route) {
            if ("x" in pt && "y" in pt) {
              expect(
                Math.hypot(pt.x - corner.x, pt.y - corner.y),
              ).toBeGreaterThanOrEqual(standoffRadius);
            }
          }
        } else if (el.type === "pcb_via") {
          expect(
            Math.hypot(el.x - corner.x, el.y - corner.y),
          ).toBeGreaterThanOrEqual(standoffRadius);
        } else if (el.type === "pcb_component") {
          const halfW = el.width / 2;
          const halfH = el.height / 2;
          const dx = Math.max(0, Math.abs(corner.x - el.center.x) - halfW);
          const dy = Math.max(0, Math.abs(corner.y - el.center.y) - halfH);
          expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(standoffRadius);
        }
      }
    }
  });

  test("contains required BOM components and values", () => {
    const { components } = rendered;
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
    expect(byName.SW1).toMatchObject({
      ftype: "simple_switch",
      manufacturer_part_number: "PZ254V-11-02P",
      supplier_part_numbers: { jlcpcb: ["C492401"] },
    });
    expect(byName.Q6).toMatchObject({
      ftype: "simple_mosfet",
      manufacturer_part_number: "AO3401A",
      supplier_part_numbers: { jlcpcb: ["C15127"] },
    });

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
      supplier_part_numbers: { jlcpcb: ["C17673"] },
    });
    expect(byName.C_CHG_IN).toMatchObject({
      ftype: "simple_capacitor",
      supplier_part_numbers: { jlcpcb: ["C1779"] },
    });
    if (byName.C_CHG_IN?.ftype === "simple_capacitor") {
      expect(byName.C_CHG_IN.capacitance).toBeCloseTo(4.7e-6, 9);
    }
    expect(byName.C_CHG_BAT).toMatchObject({
      ftype: "simple_capacitor",
      supplier_part_numbers: { jlcpcb: ["C1779"] },
    });
    if (byName.C_CHG_BAT?.ftype === "simple_capacitor") {
      expect(byName.C_CHG_BAT.capacitance).toBeCloseTo(4.7e-6, 9);
    }
    expect(byName.R_CHG_LED).toMatchObject({
      ftype: "simple_resistor",
      resistance: 1000,
      supplier_part_numbers: { jlcpcb: ["C17513"] },
    });
    expect(byName.LED_CHG).toMatchObject({
      ftype: "simple_led",
      color: "yellow",
      manufacturer_part_number: "KT-0805Y",
      supplier_part_numbers: { jlcpcb: ["C2296"] },
    });

    // Power-path load sharing (Schottky diode + P-MOSFET)
    expect(byName.D1).toMatchObject({
      ftype: "simple_diode",
      manufacturer_part_number: "B5819W",
      supplier_part_numbers: { jlcpcb: ["C8598"] },
    });
    expect(byName.Q2).toMatchObject({
      ftype: "simple_mosfet",
      manufacturer_part_number: "AO3401A",
      supplier_part_numbers: { jlcpcb: ["C15127"] },
    });
    expect(byName.R_USB_PD).toMatchObject({
      ftype: "simple_resistor",
      resistance: 10000,
      supplier_part_numbers: { jlcpcb: ["C17414"] },
    });

    // Battery-mode 3.3V LDO & USB disable inverter
    expect(byName.U_LDO).toMatchObject({
      ftype: "simple_chip",
      manufacturer_part_number: "RT9013-33GB",
      supplier_part_numbers: { jlcpcb: ["C47773"] },
    });
    expect(byName.Q3).toMatchObject({
      ftype: "simple_mosfet",
      manufacturer_part_number: "AO3400A",
      supplier_part_numbers: { jlcpcb: ["C20917"] },
    });
    expect(byName.R_EN_PU).toMatchObject({
      ftype: "simple_resistor",
      resistance: 100000,
      supplier_part_numbers: { jlcpcb: ["C149504"] },
    });
    expect(byName.C_LDO_IN).toMatchObject({
      ftype: "simple_capacitor",
      supplier_part_numbers: { jlcpcb: ["C28323"] },
    });
    if (byName.C_LDO_IN?.ftype === "simple_capacitor") {
      expect(byName.C_LDO_IN.capacitance).toBeCloseTo(1e-6, 9);
    }
    expect(byName.C_LDO_OUT).toMatchObject({
      ftype: "simple_capacitor",
      supplier_part_numbers: { jlcpcb: ["C15850"] },
    });
    if (byName.C_LDO_OUT?.ftype === "simple_capacitor") {
      expect(byName.C_LDO_OUT.capacitance).toBeCloseTo(10e-6, 9);
    }
    expect(byName.C_3V3_BULK).toMatchObject({
      ftype: "simple_capacitor",
      supplier_part_numbers: { jlcpcb: ["C45783"] },
    });
    if (byName.C_3V3_BULK?.ftype === "simple_capacitor") {
      expect(byName.C_3V3_BULK.capacitance).toBeCloseTo(22e-6, 9);
    }

    // Switched battery voltage sense divider (D2_GPIO2 enable -> D1_GPIO1 ADC)
    expect(byName.Q4).toMatchObject({
      ftype: "simple_mosfet",
      manufacturer_part_number: "AO3401A",
      supplier_part_numbers: { jlcpcb: ["C15127"] },
    });
    expect(byName.Q5).toMatchObject({
      ftype: "simple_mosfet",
      manufacturer_part_number: "AO3400A",
      supplier_part_numbers: { jlcpcb: ["C20917"] },
    });
    expect(byName.R_BAT_PU).toMatchObject({
      ftype: "simple_resistor",
      resistance: 100000,
      supplier_part_numbers: { jlcpcb: ["C149504"] },
    });
    expect(byName.R_BAT_EN_PD).toMatchObject({
      ftype: "simple_resistor",
      resistance: 100000,
      supplier_part_numbers: { jlcpcb: ["C149504"] },
    });
    expect(byName.R_BAT_TOP).toMatchObject({
      ftype: "simple_resistor",
      resistance: 10000,
      supplier_part_numbers: { jlcpcb: ["C17414"] },
    });
    expect(byName.R_BAT_BOT).toMatchObject({
      ftype: "simple_resistor",
      resistance: 10000,
      supplier_part_numbers: { jlcpcb: ["C17414"] },
    });
    expect(byName.C_BAT_ADC).toMatchObject({
      ftype: "simple_capacitor",
      supplier_part_numbers: { jlcpcb: ["C49678"] },
    });
    if (byName.C_BAT_ADC?.ftype === "simple_capacitor") {
      expect(byName.C_BAT_ADC.capacitance).toBeCloseTo(100e-9, 11);
    }

    // LED garland driver
    expect(byName.R1).toMatchObject({
      ftype: "simple_resistor",
      resistance: 220,
      supplier_part_numbers: { jlcpcb: ["C17557"] },
    });
    expect(byName.R2).toMatchObject({
      ftype: "simple_resistor",
      resistance: 10000,
      supplier_part_numbers: { jlcpcb: ["C17414"] },
    });
    expect(byName.R3).toBeUndefined();
    expect(byName.R3A).toMatchObject({
      ftype: "simple_resistor",
      resistance: 10,
      supplier_part_numbers: { jlcpcb: ["C17903"] },
    });
    expect(byName.R3B).toMatchObject({
      ftype: "simple_resistor",
      resistance: 10,
      supplier_part_numbers: { jlcpcb: ["C17903"] },
    });
    expect(byName.D2).toMatchObject({
      ftype: "simple_diode",
      manufacturer_part_number: "B5819W",
      supplier_part_numbers: { jlcpcb: ["C8598"] },
    });
    expect(byName.Q1).toMatchObject({
      ftype: "simple_mosfet",
      manufacturer_part_number: "AO3400A",
      supplier_part_numbers: { jlcpcb: ["C20917"] },
    });
    expect(byName.SW2).toMatchObject({
      ftype: "simple_switch",
      manufacturer_part_number: "SK12D07VG4",
      supplier_part_numbers: { jlcpcb: ["C393937"] },
    });
    expect(byName.J_LED).toMatchObject({
      ftype: "simple_connector",
      manufacturer_part_number: "KF350-3.5-2P",
      supplier_part_numbers: { jlcpcb: ["C474892"] },
    });
  });

  test("orients J_BAT JST-PH connector side-entry from left edge as DNP", () => {
    const { json, components } = rendered;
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
      expect(pcbComp.do_not_place).toBe(true);
    }

    const cadComp = json.find(
      (el) =>
        el.type === "cad_component" &&
        el.source_component_id === jBat?.source_component_id,
    );
    expect(cadComp).toBeUndefined();
  });

  test("orients J_LED screw terminal side-entry from right edge at 3.5mm pitch as DNP", () => {
    const { json, components } = rendered;
    const jLed = components.find((c) => c.name === "J_LED");
    expect(jLed).toBeDefined();

    const pcbComp = json.find(
      (el) =>
        el.type === "pcb_component" &&
        el.source_component_id === jLed?.source_component_id,
    );
    expect(pcbComp?.type).toBe("pcb_component");
    if (pcbComp?.type === "pcb_component") {
      expect(pcbComp.insertion_direction).toBe("from_right");
      expect(pcbComp.do_not_place).toBe(true);
    }

    const cadComp = json.find(
      (el) =>
        el.type === "cad_component" &&
        el.source_component_id === jLed?.source_component_id,
    );
    expect(cadComp).toBeUndefined();

    const pads = getHeaderPads(json, "J_LED");
    expect(pads).toHaveLength(2);
    const p1 = pads[0];
    const p2 = pads[1];
    expect(p1 && p2).toBeTruthy();
    if (p1 && p2) {
      expect(Math.abs(p2.y - p1.y)).toBeCloseTo(3.5, 2);
      expect(Math.abs(p2.x - p1.x)).toBeLessThan(0.01);
    }
  });

  test("places SW2 right-angle LED cutoff slide switch along bottom edge at 2.0mm pitch as DNP", () => {
    const { json, components } = rendered;
    const sw2 = components.find((c) => c.name === "SW2");
    expect(sw2).toBeDefined();

    const pcbComp = json.find(
      (el) =>
        el.type === "pcb_component" &&
        el.source_component_id === sw2?.source_component_id,
    );
    expect(pcbComp?.type).toBe("pcb_component");
    if (pcbComp?.type === "pcb_component") {
      expect(pcbComp.insertion_direction).toBe("from_above");
      expect(pcbComp.do_not_place).toBe(true);
    }

    const cadComp = json.find(
      (el) =>
        el.type === "cad_component" &&
        el.source_component_id === sw2?.source_component_id,
    );
    expect(cadComp).toBeUndefined();

    const pads = getHeaderPads(json, "SW2");
    expect(pads).toHaveLength(3);
    const p1 = pads[0];
    const p2 = pads[1];
    const p3 = pads[2];
    expect(p1 && p2 && p3).toBeTruthy();
    if (p1 && p2 && p3) {
      expect(p2.x - p1.x).toBeCloseTo(2.0, 2);
      expect(p3.x - p2.x).toBeCloseTo(2.0, 2);
      expect(Math.abs(p2.y - p1.y)).toBeLessThan(0.01);
      expect(Math.abs(p3.y - p2.y)).toBeLessThan(0.01);

      const anchorHoles = json
        .filter(
          (
            el,
          ): el is Extract<CircuitJson[number], { type: "pcb_plated_hole" }> =>
            el.type === "pcb_plated_hole" &&
            pcbComp?.type === "pcb_component" &&
            el.pcb_component_id === pcbComp.pcb_component_id &&
            !el.port_hints?.some((h) => /^\d+$/.test(h)),
        )
        .sort((a, b) => a.x - b.x);
      expect(anchorHoles).toHaveLength(2);
      const aL = anchorHoles[0];
      const aR = anchorHoles[1];
      expect(aL && aR).toBeTruthy();
      if (aL && aR) {
        expect(aR.x - aL.x).toBeCloseTo(8.3, 2);
        expect(p2.x - aL.x).toBeCloseTo(4.15, 2);
        expect(aR.x - p2.x).toBeCloseTo(4.15, 2);
        expect(Math.abs(aL.y - p2.y)).toBeLessThan(0.01);
        expect(Math.abs(aR.y - p2.y)).toBeLessThan(0.01);
      }
    }
  });

  test("places XIAO female headers at 15.24mm row spacing and 2.54mm pitch as DNP", () => {
    const { json, components } = rendered;

    for (const name of ["J_XIAO_L", "J_XIAO_R"]) {
      const header = components.find((c) => c.name === name);
      expect(header).toBeDefined();
      const pcbComp = json.find(
        (el) =>
          el.type === "pcb_component" &&
          el.source_component_id === header?.source_component_id,
      );
      expect(pcbComp?.type).toBe("pcb_component");
      if (pcbComp?.type === "pcb_component") {
        expect(pcbComp.do_not_place).toBe(true);
      }
      const cadComp = json.find(
        (el) =>
          el.type === "cad_component" &&
          el.source_component_id === header?.source_component_id,
      );
      expect(cadComp).toBeUndefined();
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

  test("populates only SMT components (marks all THT parts DNP for Grid Proto)", () => {
    const { json, components } = rendered;
    const dnpNames = new Set([
      "J_BAT",
      "SW1",
      "J_XIAO_L",
      "J_XIAO_R",
      "SW2",
      "J_LED",
    ]);
    const pcbBySource = new Map(
      json
        .filter((el) => el.type === "pcb_component")
        .map((el) => [el.source_component_id, el]),
    );
    const platedHoleCompIds = new Set(
      json
        .filter((el) => el.type === "pcb_plated_hole")
        .map((el) => el.pcb_component_id),
    );

    for (const name of dnpNames) {
      const comp = components.find((c) => c.name === name);
      expect(comp).toBeDefined();
      const pcbComp = comp
        ? pcbBySource.get(comp.source_component_id)
        : undefined;
      expect(pcbComp?.do_not_place).toBe(true);
    }

    const q1 = components.find((c) => c.name === "Q1");
    expect(q1).toBeDefined();
    const q1Pcb = q1 ? pcbBySource.get(q1.source_component_id) : undefined;
    expect(q1Pcb?.do_not_place).toBe(false);
    expect(q1Pcb && platedHoleCompIds.has(q1Pcb.pcb_component_id)).toBe(false);

    for (const pcbComp of pcbBySource.values()) {
      if (!pcbComp.do_not_place) {
        expect(platedHoleCompIds.has(pcbComp.pcb_component_id)).toBe(false);
      }
    }
  });

  test("defines required VUSB, VBAT, VSYS, V3V3, and GND nets", () => {
    const { json } = rendered;
    const netNames = json
      .filter((el) => el.type === "source_net")
      .map((el) => el.name);

    expect(netNames).toContain("VUSB");
    expect(netNames).toContain("VBAT");
    expect(netNames).toContain("VSYS");
    expect(netNames).toContain("V3V3");
    expect(netNames).toContain("GND");
  });

  test("connects battery, charger, power-path, 3.3V LDO, XIAO headers, and LED driver with proper rail isolation", () => {
    const { json } = rendered;

    const vusb = getNetId(json, "VUSB");
    const vbat = getNetId(json, "VBAT");
    const vsys = getNetId(json, "VSYS");
    const v3v3 = getNetId(json, "V3V3");
    const gnd = getNetId(json, "GND");
    const port = (comp: string, pin: string) => getPortId(json, comp, pin);

    // Battery input, disconnect switch, and reverse-polarity guard (Q6)
    expect(
      areConnected(json, port("J_BAT", "BAT_RAW"), port("SW1", "pin1")),
    ).toBe(true);
    expect(areConnected(json, port("SW1", "pin2"), port("Q6", "drain"))).toBe(
      true,
    );
    expect(areConnected(json, port("Q6", "source"), vbat)).toBe(true);
    expect(areConnected(json, port("Q6", "gate"), gnd)).toBe(true);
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
    expect(areConnected(json, vusb, port("R_CHG_LED", "pin1"))).toBe(true);
    expect(
      areConnected(json, port("R_CHG_LED", "pin2"), port("LED_CHG", "anode")),
    ).toBe(true);
    expect(
      areConnected(json, port("LED_CHG", "cathode"), port("U_CHG", "STAT")),
    ).toBe(true);

    // Power-path load sharing: D1 (B5819W Schottky) + Q2 (AO3401A, drain=VBAT, source=VSYS)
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
    expect(areConnected(json, port("C_3V3_BULK", "pin1"), v3v3)).toBe(true);
    expect(areConnected(json, port("C_3V3_BULK", "pin2"), gnd)).toBe(true);

    // Switched battery voltage divider
    expect(areConnected(json, port("Q4", "source"), vbat)).toBe(true);
    expect(areConnected(json, port("R_BAT_PU", "pin1"), vbat)).toBe(true);
    expect(
      areConnected(json, port("R_BAT_PU", "pin2"), port("Q4", "gate")),
    ).toBe(true);
    expect(areConnected(json, port("Q5", "drain"), port("Q4", "gate"))).toBe(
      true,
    );
    expect(areConnected(json, port("Q5", "source"), gnd)).toBe(true);
    expect(
      areConnected(json, port("J_XIAO_L", "D2_GPIO2"), port("Q5", "gate")),
    ).toBe(true);
    expect(
      areConnected(json, port("R_BAT_EN_PD", "pin1"), port("Q5", "gate")),
    ).toBe(true);
    expect(areConnected(json, port("R_BAT_EN_PD", "pin2"), gnd)).toBe(true);
    expect(
      areConnected(json, port("Q4", "drain"), port("R_BAT_TOP", "pin1")),
    ).toBe(true);
    expect(
      areConnected(
        json,
        port("R_BAT_TOP", "pin2"),
        port("J_XIAO_L", "D1_GPIO1"),
      ),
    ).toBe(true);
    expect(
      areConnected(json, port("R_BAT_TOP", "pin2"), port("R_BAT_BOT", "pin1")),
    ).toBe(true);
    expect(areConnected(json, port("R_BAT_BOT", "pin2"), gnd)).toBe(true);
    expect(
      areConnected(json, port("R_BAT_TOP", "pin2"), port("C_BAT_ADC", "pin1")),
    ).toBe(true);
    expect(areConnected(json, port("C_BAT_ADC", "pin2"), gnd)).toBe(true);

    // LED garland driver fed from VSYS through SW2 cutoff switch
    expect(areConnected(json, vsys, port("SW2", "pin1"))).toBe(true);
    expect(areConnected(json, port("SW2", "pin2"), port("R3A", "pin1"))).toBe(
      true,
    );
    expect(areConnected(json, port("SW2", "pin2"), port("R3B", "pin1"))).toBe(
      true,
    );
    expect(
      areConnected(json, port("R3A", "pin2"), port("J_LED", "LED_POS")),
    ).toBe(true);
    expect(
      areConnected(json, port("R3B", "pin2"), port("J_LED", "LED_POS")),
    ).toBe(true);
    expect(
      areConnected(json, port("D2", "cathode"), port("J_LED", "LED_POS")),
    ).toBe(true);
    expect(
      areConnected(json, port("D2", "anode"), port("J_LED", "LED_NEG")),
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
    expect(areConnected(json, port("SW1", "pin2"), vbat)).toBe(false);
    expect(areConnected(json, vusb, vbat)).toBe(false);
    expect(areConnected(json, vusb, vsys)).toBe(false);
    expect(areConnected(json, vbat, vsys)).toBe(false);
    expect(areConnected(json, vsys, port("R3A", "pin1"))).toBe(false);
    expect(areConnected(json, vsys, port("R3B", "pin1"))).toBe(false);
    expect(areConnected(json, vsys, port("J_LED", "LED_POS"))).toBe(false);
    expect(areConnected(json, vbat, port("R_CHG_LED", "pin1"))).toBe(false);
    expect(areConnected(json, vbat, port("R_BAT_TOP", "pin1"))).toBe(false);
    expect(areConnected(json, vbat, port("J_XIAO_L", "D1_GPIO1"))).toBe(false);
    expect(
      areConnected(
        json,
        port("J_XIAO_L", "D1_GPIO1"),
        port("J_XIAO_L", "D2_GPIO2"),
      ),
    ).toBe(false);
  });

  test("enforces 2-layer RF keepout zone beneath XIAO ESP32-C6 ceramic antenna", () => {
    const { json } = rendered;
    const zone = { minX: -7.75, maxX: 3.75, minY: -9.2, maxY: -1.8 };

    const keepout = json.find(
      (el): el is Extract<CircuitJson[number], { type: "pcb_keepout" }> =>
        el.type === "pcb_keepout" &&
        el.shape === "rect" &&
        el.layers.includes("top") &&
        el.layers.includes("bottom") &&
        el.center.x - el.width / 2 <= zone.minX + 0.01 &&
        el.center.x + el.width / 2 >= zone.maxX - 0.01 &&
        el.center.y - el.height / 2 <= zone.minY + 0.01 &&
        el.center.y + el.height / 2 >= zone.maxY - 0.01,
    );
    expect(keepout).toBeDefined();

    // No component bbox overlaps the RF keepout zone
    for (const el of json) {
      if (el.type !== "pcb_component") continue;
      const minX = el.center.x - el.width / 2;
      const maxX = el.center.x + el.width / 2;
      const minY = el.center.y - el.height / 2;
      const maxY = el.center.y + el.height / 2;
      const overlaps =
        minX < zone.maxX &&
        maxX > zone.minX &&
        minY < zone.maxY &&
        maxY > zone.minY;
      expect(overlaps).toBe(false);
    }

    // No via inside the RF keepout zone
    for (const el of json) {
      if (el.type !== "pcb_via") continue;
      const inside =
        el.x > zone.minX &&
        el.x < zone.maxX &&
        el.y > zone.minY &&
        el.y < zone.maxY;
      expect(inside).toBe(false);
    }

    // No trace point or segment intersects the RF keepout zone
    const pointInRect = (x: number, y: number) =>
      x > zone.minX && x < zone.maxX && y > zone.minY && y < zone.maxY;

    const segIntersectsRect = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
    ) => {
      if (pointInRect(x1, y1) || pointInRect(x2, y2)) return true;
      // Liang-Barsky clipping against open rect interior
      const dx = x2 - x1;
      const dy = y2 - y1;
      let t0 = 0;
      let t1 = 1;
      const checks: [number, number][] = [
        [-dx, x1 - zone.minX],
        [dx, zone.maxX - x1],
        [-dy, y1 - zone.minY],
        [dy, zone.maxY - y1],
      ];
      for (const [p, q] of checks) {
        if (p === 0) {
          if (q <= 0) return false;
        } else {
          const r = q / p;
          if (p < 0) {
            if (r > t1) return false;
            if (r > t0) t0 = r;
          } else {
            if (r < t0) return false;
            if (r < t1) t1 = r;
          }
        }
      }
      return t0 < t1;
    };

    for (const el of json) {
      if (el.type !== "pcb_trace") continue;
      let prev: { x: number; y: number } | undefined;
      for (const pt of el.route) {
        if ("x" in pt && "y" in pt) {
          expect(pointInRect(pt.x, pt.y)).toBe(false);
          if (prev) {
            expect(segIntersectsRect(prev.x, prev.y, pt.x, pt.y)).toBe(false);
          }
          prev = { x: pt.x, y: pt.y };
        }
      }
    }

    // No copper pour covers sample points inside the RF keepout zone
    const pointInRing = (
      x: number,
      y: number,
      vertices: { x: number; y: number }[],
    ) => {
      let inside = false;
      for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
        const vi = vertices[i];
        const vj = vertices[j];
        if (!vi || !vj) continue;
        const intersect =
          vi.y > y !== vj.y > y &&
          x < ((vj.x - vi.x) * (y - vi.y)) / (vj.y - vi.y) + vi.x;
        if (intersect) inside = !inside;
      }
      return inside;
    };

    const samples = [
      { x: -2, y: -5.5 },
      { x: -2, y: -3.5 },
      { x: -6, y: -4.5 },
      { x: 2, y: -4.5 },
    ];
    const pours = json.filter(
      (el): el is Extract<CircuitJson[number], { type: "pcb_copper_pour" }> =>
        el.type === "pcb_copper_pour",
    );
    expect(pours.length).toBeGreaterThan(0);
    for (const pour of pours) {
      if (pour.shape !== "brep") continue;
      for (const pt of samples) {
        const inOuter = pointInRing(
          pt.x,
          pt.y,
          pour.brep_shape.outer_ring.vertices,
        );
        const inHole = pour.brep_shape.inner_rings.some((ring) =>
          pointInRing(pt.x, pt.y, ring.vertices),
        );
        expect(inOuter && !inHole).toBe(false);
      }
    }
  });

  test("adds bottom GND copper pour and widens power and LED traces to 0.5mm-0.6mm", () => {
    const { json } = rendered;
    const gndId = getNetId(json, "GND");
    expect(gndId).toBeDefined();

    const bottomGndPour = json.find(
      (el): el is Extract<CircuitJson[number], { type: "pcb_copper_pour" }> =>
        el.type === "pcb_copper_pour" &&
        el.layer === "bottom" &&
        el.source_net_id === gndId,
    );
    expect(bottomGndPour).toBeDefined();

    const powerNetNames = ["VUSB", "VBAT", "VSYS", "V3V3", "GND"];
    const powerNetIds = new Set<string>();
    for (const name of powerNetNames) {
      const net = json.find(
        (el): el is Extract<CircuitJson[number], { type: "source_net" }> =>
          el.type === "source_net" && el.name === name,
      );
      expect(net).toBeDefined();
      if (net) {
        powerNetIds.add(net.source_net_id);
        expect(net.trace_width).toBeGreaterThanOrEqual(0.5);
        expect(net.trace_width).toBeLessThanOrEqual(0.6);
      }
    }

    const explicitWideDisplayNames = new Set([
      ".J_BAT > .BAT_RAW to .SW1 > .pin1",
      ".SW1 > .pin2 to .Q6 > .drain",
      ".R3B > .pin1 to .R3A > .pin1",
      ".SW2 > .pin2 to .R3B > .pin1",
      ".R3A > .pin2 to .J_LED > .LED_POS",
      ".R3B > .pin2 to .J_LED > .LED_POS",
      ".D2 > .cathode to .J_LED > .LED_POS",
      ".D2 > .anode to .J_LED > .LED_NEG",
      ".J_LED > .LED_NEG to .Q1 > .drain",
    ]);
    const sourceTraceById = new Map(
      json
        .filter(
          (el): el is Extract<CircuitJson[number], { type: "source_trace" }> =>
            el.type === "source_trace",
        )
        .map((t) => [t.source_trace_id, t]),
    );

    let checkedPowerCount = 0;
    let checkedExplicitCount = 0;
    for (const el of json) {
      if (el.type !== "pcb_trace" || !el.source_trace_id) continue;
      const st = sourceTraceById.get(el.source_trace_id);
      if (!st) continue;
      const widths = el.route
        .filter(
          (seg): seg is typeof seg & { width: number } =>
            "width" in seg && typeof seg.width === "number",
        )
        .map((seg) => seg.width);
      if (widths.length === 0) continue;

      const isExplicitWide =
        st.display_name !== undefined &&
        explicitWideDisplayNames.has(st.display_name);
      const isPowerNet = st.connected_source_net_ids.some((id) =>
        powerNetIds.has(id),
      );

      if (isExplicitWide) {
        // Explicit battery and LED traces must hold full 0.5mm-0.6mm width end-to-end
        for (const w of widths) {
          expect(w).toBeGreaterThanOrEqual(0.5);
          expect(w).toBeLessThanOrEqual(0.6);
        }
        checkedExplicitCount++;
      } else if (isPowerNet) {
        // Power nets route nominally at 0.5mm (autorouter may neck down entering narrow SOT-23 pads)
        const maxW = Math.max(...widths);
        expect(maxW).toBeGreaterThanOrEqual(0.5);
        expect(maxW).toBeLessThanOrEqual(0.6);
        checkedPowerCount++;
      }
    }
    expect(checkedExplicitCount).toBeGreaterThanOrEqual(7);
    expect(checkedPowerCount).toBeGreaterThan(0);
  });

  test("renders J_BAT/J_LED polarity and SW1/SW2 function silkscreen clear of pads and mounting holes", () => {
    const { json } = rendered;
    const texts = json.filter(
      (
        el,
      ): el is Extract<CircuitJson[number], { type: "pcb_silkscreen_text" }> =>
        el.type === "pcb_silkscreen_text" && el.layer === "top",
    );

    const jBatPads = getHeaderPads(json, "J_BAT");
    const jLedPads = getHeaderPads(json, "J_LED");
    const sw1Pads = getHeaderPads(json, "SW1");
    const sw2Pads = getHeaderPads(json, "SW2");
    expect(jBatPads.length).toBe(2);
    expect(jLedPads.length).toBe(2);
    expect(sw1Pads.length).toBeGreaterThan(0);
    expect(sw2Pads.length).toBeGreaterThan(0);

    const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
      Math.hypot(a.x - b.x, a.y - b.y);

    const pluses = texts.filter((t) => t.text === "+");
    const minuses = texts.filter((t) => t.text === "-");
    const batSw = texts.find((t) => t.text === "BAT SW");
    const ledSw = texts.find((t) => t.text === "LED ON/OFF");
    expect(batSw).toBeDefined();
    expect(ledSw).toBeDefined();

    // J_BAT polarity: + closer to pin1 (BAT_RAW) than pin2, - closer to pin2 (GND) than pin1
    const jBatP1 = jBatPads[0];
    const jBatP2 = jBatPads[1];
    expect(jBatP1 && jBatP2).toBeTruthy();
    const jBatPlus =
      jBatP1 && jBatP2
        ? pluses.find(
            (t) =>
              dist(t.anchor_position, jBatP1) <= 4.5 &&
              dist(t.anchor_position, jBatP1) < dist(t.anchor_position, jBatP2),
          )
        : undefined;
    const jBatMinus =
      jBatP1 && jBatP2
        ? minuses.find(
            (t) =>
              dist(t.anchor_position, jBatP2) <= 4.5 &&
              dist(t.anchor_position, jBatP2) < dist(t.anchor_position, jBatP1),
          )
        : undefined;
    expect(jBatPlus).toBeDefined();
    expect(jBatMinus).toBeDefined();

    // J_LED polarity: + closer to pin1 (LED_POS) than pin2, - closer to pin2 (LED_NEG) than pin1
    const jLedP1 = jLedPads[0];
    const jLedP2 = jLedPads[1];
    expect(jLedP1 && jLedP2).toBeTruthy();
    const jLedPlus =
      jLedP1 && jLedP2
        ? pluses.find(
            (t) =>
              dist(t.anchor_position, jLedP1) <= 4.5 &&
              dist(t.anchor_position, jLedP1) < dist(t.anchor_position, jLedP2),
          )
        : undefined;
    const jLedMinus =
      jLedP1 && jLedP2
        ? minuses.find(
            (t) =>
              dist(t.anchor_position, jLedP2) <= 4.5 &&
              dist(t.anchor_position, jLedP2) < dist(t.anchor_position, jLedP1),
          )
        : undefined;
    expect(jLedPlus).toBeDefined();
    expect(jLedMinus).toBeDefined();

    if (batSw) {
      expect(
        Math.min(...sw1Pads.map((p) => dist(batSw.anchor_position, p))),
      ).toBeLessThanOrEqual(5);
    }
    if (ledSw) {
      expect(
        Math.min(...sw2Pads.map((p) => dist(ledSw.anchor_position, p))),
      ).toBeLessThanOrEqual(5);
    }

    const holes = [
      { x: -19, y: -14 },
      { x: -19, y: 14 },
      { x: 19, y: -14 },
      { x: 19, y: 14 },
    ];
    const requiredLabels = [
      jBatPlus,
      jBatMinus,
      jLedPlus,
      jLedMinus,
      batSw,
      ledSw,
    ].filter((l): l is NonNullable<typeof l> => Boolean(l));
    expect(requiredLabels).toHaveLength(6);

    for (const label of requiredLabels) {
      const { x, y } = label.anchor_position;
      expect(Math.abs(x)).toBeLessThanOrEqual(21.5);
      expect(Math.abs(y)).toBeLessThanOrEqual(16.5);
      for (const hole of holes) {
        expect(dist(label.anchor_position, hole)).toBeGreaterThanOrEqual(3.0);
      }
      for (const el of json) {
        if (el.type === "pcb_plated_hole") {
          const r =
            el.shape === "circle"
              ? el.outer_diameter / 2
              : "outer_width" in el && "outer_height" in el
                ? Math.max(el.outer_width, el.outer_height) / 2
                : 0.75;
          expect(dist(label.anchor_position, el)).toBeGreaterThan(r);
        } else if (el.type === "pcb_smtpad" && el.shape === "rect") {
          const inside =
            x >= el.x - el.width / 2 &&
            x <= el.x + el.width / 2 &&
            y >= el.y - el.height / 2 &&
            y <= el.y + el.height / 2;
          expect(inside).toBe(false);
        }
      }
    }
  });

  test("keeps top silkscreen labels clear of other component pads and overlapping text", () => {
    const { json } = rendered;
    const texts = json.filter(
      (
        el,
      ): el is Extract<CircuitJson[number], { type: "pcb_silkscreen_text" }> =>
        el.type === "pcb_silkscreen_text" && el.layer === "top",
    );

    const getBbox = (t: (typeof texts)[number]) => {
      const w = Math.max(t.font_size, t.text.length * t.font_size * 0.65);
      const h = t.font_size * 1.1;
      const rot = (((t.ccw_rotation ?? 0) % 180) + 180) % 180;
      const vertical = Math.abs(rot - 90) < 45;
      const bw = vertical ? h : w;
      const bh = vertical ? w : h;
      return {
        minX: t.anchor_position.x - bw / 2,
        maxX: t.anchor_position.x + bw / 2,
        minY: t.anchor_position.y - bh / 2,
        maxY: t.anchor_position.y + bh / 2,
      };
    };

    const textOverlaps: string[] = [];
    for (let i = 0; i < texts.length; i++) {
      const ti = texts[i];
      if (!ti) continue;
      const a = getBbox(ti);
      for (let j = i + 1; j < texts.length; j++) {
        const tj = texts[j];
        if (!tj) continue;
        const b = getBbox(tj);
        const dx = Math.max(0, Math.max(a.minX - b.maxX, b.minX - a.maxX));
        const dy = Math.max(0, Math.max(a.minY - b.maxY, b.minY - a.maxY));
        const gap = Math.hypot(dx, dy);
        if (gap < 0.2) {
          textOverlaps.push(
            `"${ti.text}" (${ti.anchor_position.x.toFixed(2)},${ti.anchor_position.y.toFixed(2)}) <-> "${tj.text}" (${tj.anchor_position.x.toFixed(2)},${tj.anchor_position.y.toFixed(2)}) gap=${gap.toFixed(2)}`,
          );
        }
      }
    }
    expect(textOverlaps).toEqual([]);

    const padOverlaps: string[] = [];
    for (const t of texts) {
      const tb = getBbox(t);
      for (const el of json) {
        if (el.type !== "pcb_smtpad" && el.type !== "pcb_plated_hole") continue;
        if (!("x" in el) || !("y" in el)) continue;
        if (el.pcb_component_id && el.pcb_component_id === t.pcb_component_id) {
          continue;
        }
        const pw =
          "width" in el && typeof el.width === "number"
            ? el.width
            : "outer_diameter" in el && typeof el.outer_diameter === "number"
              ? el.outer_diameter
              : "outer_width" in el && typeof el.outer_width === "number"
                ? el.outer_width
                : 1;
        const ph =
          "height" in el && typeof el.height === "number"
            ? el.height
            : "outer_diameter" in el && typeof el.outer_diameter === "number"
              ? el.outer_diameter
              : "outer_height" in el && typeof el.outer_height === "number"
                ? el.outer_height
                : 1;
        const px0 = el.x - pw / 2;
        const px1 = el.x + pw / 2;
        const py0 = el.y - ph / 2;
        const py1 = el.y + ph / 2;
        if (tb.minX < px1 && tb.maxX > px0 && tb.minY < py1 && tb.maxY > py0) {
          padOverlaps.push(
            `"${t.text}" (${t.anchor_position.x.toFixed(2)},${t.anchor_position.y.toFixed(2)}) hits pad (${el.x.toFixed(2)},${el.y.toFixed(2)})`,
          );
        }
      }
    }
    expect(padOverlaps).toEqual([]);
  });

  test("verifies USB vs battery power-path switching via ngspice", async () => {
    const batOnly = await simulateBoard(
      <Board />,
      <>
        <voltagesource name="V_BAT" voltage="3.7V" />
        <trace from=".V_BAT > .pin1" to="net.VBAT" />
        <trace from=".V_BAT > .pin2" to="net.GND" />
        <resistor
          name="R_SYS_LOAD"
          resistance="1kohm"
          footprint="0402"
          layer="bottom"
          pcbX={0}
          pcbY={10}
        />
        <trace from=".R_SYS_LOAD > .pin1" to="net.VSYS" />
        <trace from=".R_SYS_LOAD > .pin2" to="net.GND" />
        <voltageprobe name="VP_VUSB" connectsTo="net.VUSB" />
        <voltageprobe name="VP_VSYS" connectsTo="net.VSYS" />
        <analogsimulation
          duration="5ms"
          timePerStep="0.2ms"
          spiceEngine="ngspice"
        />
      </>,
    );
    expect(batOnly.errors).toEqual([]);
    const batVusb = batOnly.voltageByProbe.VP_VUSB?.final ?? Number.NaN;
    const batVsys = batOnly.voltageByProbe.VP_VSYS?.final ?? Number.NaN;
    expect(batVusb).toBeLessThan(0.05);
    expect(batVsys).toBeGreaterThan(3.5);
    expect(batVsys).toBeLessThan(3.75);

    const usbMode = await simulateBoard(
      <Board />,
      <>
        <voltagesource name="V_BAT" voltage="3.7V" />
        <trace from=".V_BAT > .pin1" to="net.VBAT" />
        <trace from=".V_BAT > .pin2" to="net.GND" />
        <voltagesource name="V_USB" voltage="5V" />
        <trace from=".V_USB > .pin1" to="net.VUSB" />
        <trace from=".V_USB > .pin2" to="net.GND" />
        <resistor
          name="R_SYS_LOAD"
          resistance="1kohm"
          footprint="0402"
          layer="bottom"
          pcbX={0}
          pcbY={10}
        />
        <trace from=".R_SYS_LOAD > .pin1" to="net.VSYS" />
        <trace from=".R_SYS_LOAD > .pin2" to="net.GND" />
        <voltageprobe name="VP_VUSB" connectsTo="net.VUSB" />
        <voltageprobe name="VP_VSYS" connectsTo="net.VSYS" />
        <analogsimulation
          duration="5ms"
          timePerStep="0.2ms"
          spiceEngine="ngspice"
        />
      </>,
    );
    expect(usbMode.errors).toEqual([]);
    const usbVusb = usbMode.voltageByProbe.VP_VUSB?.final ?? Number.NaN;
    const usbVsys = usbMode.voltageByProbe.VP_VSYS?.final ?? Number.NaN;
    expect(usbVusb).toBeCloseTo(5.0, 2);
    expect(usbVsys).toBeGreaterThan(4.1);
    expect(usbVsys).toBeLessThan(4.6);
  });

  test("verifies Q3 disables U_LDO.EN on USB and R_EN_PU enables it on battery via ngspice", async () => {
    const batOnly = await simulateBoard(
      <Board />,
      <>
        <voltagesource name="V_BAT" voltage="3.7V" />
        <trace from=".V_BAT > .pin1" to="net.VBAT" />
        <trace from=".V_BAT > .pin2" to="net.GND" />
        <resistor
          name="R_SYS_LOAD"
          resistance="1kohm"
          footprint="0402"
          layer="bottom"
          pcbX={0}
          pcbY={10}
        />
        <trace from=".R_SYS_LOAD > .pin1" to="net.VSYS" />
        <trace from=".R_SYS_LOAD > .pin2" to="net.GND" />
        <voltageprobe name="VP_LDO_EN" connectsTo=".U_LDO > .EN" />
        <analogsimulation
          duration="5ms"
          timePerStep="0.2ms"
          spiceEngine="ngspice"
        />
      </>,
    );
    expect(batOnly.errors).toEqual([]);
    expect(
      batOnly.voltageByProbe.VP_LDO_EN?.final ?? Number.NaN,
    ).toBeGreaterThan(3.4);

    const usbMode = await simulateBoard(
      <Board />,
      <>
        <voltagesource name="V_BAT" voltage="3.7V" />
        <trace from=".V_BAT > .pin1" to="net.VBAT" />
        <trace from=".V_BAT > .pin2" to="net.GND" />
        <voltagesource name="V_USB" voltage="5V" />
        <trace from=".V_USB > .pin1" to="net.VUSB" />
        <trace from=".V_USB > .pin2" to="net.GND" />
        <resistor
          name="R_SYS_LOAD"
          resistance="1kohm"
          footprint="0402"
          layer="bottom"
          pcbX={0}
          pcbY={10}
        />
        <trace from=".R_SYS_LOAD > .pin1" to="net.VSYS" />
        <trace from=".R_SYS_LOAD > .pin2" to="net.GND" />
        <voltageprobe name="VP_LDO_EN" connectsTo=".U_LDO > .EN" />
        <analogsimulation
          duration="5ms"
          timePerStep="0.2ms"
          spiceEngine="ngspice"
        />
      </>,
    );
    expect(usbMode.errors).toEqual([]);
    expect(usbMode.voltageByProbe.VP_LDO_EN?.final ?? Number.NaN).toBeLessThan(
      0.1,
    );
  });

  test("verifies Q4/Q5 switched battery ADC divider off-leakage and VBAT/2 ratio via ngspice", async () => {
    const offRes = await simulateBoard(
      <Board />,
      <>
        <voltagesource name="V_BAT" voltage="4.0V" />
        <trace from=".V_BAT > .pin1" to="net.VBAT" />
        <trace from=".V_BAT > .pin2" to="net.GND" />
        <voltagesource name="V_EN" voltage="0V" />
        <trace from=".V_EN > .pin1" to="net.BAT_SENSE_EN" />
        <trace from=".V_EN > .pin2" to="net.GND" />
        <voltageprobe name="VP_Q4_D" connectsTo=".Q4 > .drain" />
        <voltageprobe name="VP_ADC" connectsTo=".J_XIAO_L > .D1_GPIO1" />
        <analogsimulation
          duration="5ms"
          timePerStep="0.2ms"
          spiceEngine="ngspice"
        />
      </>,
    );
    expect(offRes.errors).toEqual([]);
    expect(offRes.voltageByProbe.VP_Q4_D?.final ?? Number.NaN).toBeLessThan(
      0.01,
    );
    expect(offRes.voltageByProbe.VP_ADC?.final ?? Number.NaN).toBeLessThan(
      0.01,
    );

    const onRes = await simulateBoard(
      <Board />,
      <>
        <voltagesource name="V_BAT" voltage="4.0V" />
        <trace from=".V_BAT > .pin1" to="net.VBAT" />
        <trace from=".V_BAT > .pin2" to="net.GND" />
        <voltagesource name="V_EN" voltage="3.3V" />
        <trace from=".V_EN > .pin1" to="net.BAT_SENSE_EN" />
        <trace from=".V_EN > .pin2" to="net.GND" />
        <voltageprobe name="VP_Q4_G" connectsTo=".Q4 > .gate" />
        <voltageprobe name="VP_Q4_D" connectsTo=".Q4 > .drain" />
        <voltageprobe name="VP_ADC" connectsTo=".J_XIAO_L > .D1_GPIO1" />
        <analogsimulation
          duration="8ms"
          timePerStep="0.2ms"
          spiceEngine="ngspice"
        />
      </>,
    );
    expect(onRes.errors).toEqual([]);
    expect(onRes.voltageByProbe.VP_Q4_G?.final ?? Number.NaN).toBeLessThan(0.1);
    expect(onRes.voltageByProbe.VP_Q4_D?.final ?? Number.NaN).toBeGreaterThan(
      3.95,
    );
    expect(onRes.voltageByProbe.VP_ADC?.final ?? Number.NaN).toBeCloseTo(
      2.0,
      2,
    );
  });

  test("verifies Q1 low-side gate drive and LED driver switching via ngspice", async () => {
    const offRes = await simulateBoard(
      <Board />,
      <>
        <voltagesource name="V_SYS" voltage="3.7V" />
        <trace from=".V_SYS > .pin1" to="net.VSYS" />
        <trace from=".V_SYS > .pin2" to="net.GND" />
        <resistor
          name="R_SW2_CLOSED"
          resistance="0.1ohm"
          footprint="0402"
          layer="bottom"
          pcbX={0}
          pcbY={10}
        />
        <trace from=".R_SW2_CLOSED > .pin1" to=".SW2 > .pin1" />
        <trace from=".R_SW2_CLOSED > .pin2" to=".SW2 > .pin2" />
        <resistor
          name="R_LED_LOAD"
          resistance="50ohm"
          footprint="0402"
          layer="bottom"
          pcbX={0}
          pcbY={12}
        />
        <trace from=".R_LED_LOAD > .pin1" to=".J_LED > .LED_POS" />
        <trace from=".R_LED_LOAD > .pin2" to=".J_LED > .LED_NEG" />
        <voltagesource name="V_PWM" voltage="0V" />
        <trace from=".V_PWM > .pin1" to=".J_XIAO_L > .D0_GPIO0" />
        <trace from=".V_PWM > .pin2" to="net.GND" />
        <voltageprobe name="VP_GATE" connectsTo=".Q1 > .gate" />
        <voltageprobe name="VP_LED_POS" connectsTo=".J_LED > .LED_POS" />
        <voltageprobe name="VP_LED_NEG" connectsTo=".J_LED > .LED_NEG" />
        <analogsimulation
          duration="2ms"
          timePerStep="0.2ms"
          spiceEngine="ngspice"
        />
      </>,
    );
    expect(offRes.errors).toEqual([]);
    const offGate = offRes.voltageByProbe.VP_GATE?.final ?? Number.NaN;
    const offPos = offRes.voltageByProbe.VP_LED_POS?.final ?? Number.NaN;
    const offNeg = offRes.voltageByProbe.VP_LED_NEG?.final ?? Number.NaN;
    expect(offGate).toBeLessThan(0.05);
    expect(offNeg).toBeGreaterThan(3.6);
    expect(Math.abs(offPos - offNeg)).toBeLessThan(0.05);

    const onRes = await simulateBoard(
      <Board />,
      <>
        <voltagesource name="V_SYS" voltage="3.7V" />
        <trace from=".V_SYS > .pin1" to="net.VSYS" />
        <trace from=".V_SYS > .pin2" to="net.GND" />
        <resistor
          name="R_SW2_CLOSED"
          resistance="0.1ohm"
          footprint="0402"
          layer="bottom"
          pcbX={0}
          pcbY={10}
        />
        <trace from=".R_SW2_CLOSED > .pin1" to=".SW2 > .pin1" />
        <trace from=".R_SW2_CLOSED > .pin2" to=".SW2 > .pin2" />
        <resistor
          name="R_LED_LOAD"
          resistance="50ohm"
          footprint="0402"
          layer="bottom"
          pcbX={0}
          pcbY={12}
        />
        <trace from=".R_LED_LOAD > .pin1" to=".J_LED > .LED_POS" />
        <trace from=".R_LED_LOAD > .pin2" to=".J_LED > .LED_NEG" />
        <voltagesource name="V_PWM" voltage="3.3V" />
        <trace from=".V_PWM > .pin1" to=".J_XIAO_L > .D0_GPIO0" />
        <trace from=".V_PWM > .pin2" to="net.GND" />
        <voltageprobe name="VP_GATE" connectsTo=".Q1 > .gate" />
        <voltageprobe name="VP_LED_POS" connectsTo=".J_LED > .LED_POS" />
        <voltageprobe name="VP_LED_NEG" connectsTo=".J_LED > .LED_NEG" />
        <analogsimulation
          duration="2ms"
          timePerStep="0.2ms"
          spiceEngine="ngspice"
        />
      </>,
    );
    expect(onRes.errors).toEqual([]);
    const onGate = onRes.voltageByProbe.VP_GATE?.final ?? Number.NaN;
    const onPos = onRes.voltageByProbe.VP_LED_POS?.final ?? Number.NaN;
    const onNeg = onRes.voltageByProbe.VP_LED_NEG?.final ?? Number.NaN;
    expect(onGate).toBeCloseTo(3.23, 2);
    expect(onNeg).toBeLessThan(0.5);
    expect(onPos).toBeLessThan(3.5);
    expect((onPos - onNeg) / 50).toBeGreaterThan(0.05);
  });

  test("uses datasheet/supplier-matched pad geometry for Q1-Q6 and D1-D2", () => {
    const { json, components } = rendered;
    const compByName = new Map(components.map((c) => [c.name, c]));
    const pcbBySrc = new Map(
      json
        .filter(
          (el): el is Extract<CircuitJson[number], { type: "pcb_component" }> =>
            el.type === "pcb_component",
        )
        .map((el) => [el.source_component_id, el]),
    );
    const getCompPads = (name: string) => {
      const comp = compByName.get(name);
      expect(comp).toBeDefined();
      const pcb = comp ? pcbBySrc.get(comp.source_component_id) : undefined;
      expect(pcb).toBeDefined();
      if (!comp || !pcb) return { pcb: undefined, pads: [] };
      const pcbPorts = new Map(
        json
          .filter(
            (el): el is Extract<CircuitJson[number], { type: "pcb_port" }> =>
              el.type === "pcb_port" &&
              el.pcb_component_id === pcb.pcb_component_id,
          )
          .map((p) => [p.pcb_port_id, p]),
      );
      const srcPorts = new Map(
        json
          .filter(
            (el): el is Extract<CircuitJson[number], { type: "source_port" }> =>
              el.type === "source_port" &&
              el.source_component_id === comp.source_component_id,
          )
          .map((p) => [p.source_port_id, p]),
      );
      const pads = json
        .filter(
          (
            el,
          ): el is Extract<
            CircuitJson[number],
            { type: "pcb_smtpad"; shape: "rect" }
          > =>
            el.type === "pcb_smtpad" &&
            el.shape === "rect" &&
            el.pcb_component_id === pcb.pcb_component_id,
        )
        .map((pad) => {
          const pp = pad.pcb_port_id
            ? pcbPorts.get(pad.pcb_port_id)
            : undefined;
          const sp = pp ? srcPorts.get(pp.source_port_id) : undefined;
          return {
            name: sp?.name,
            pin: sp?.pin_number,
            dx: pad.x - pcb.center.x,
            dy: pad.y - pcb.center.y,
            width: pad.width,
            height: pad.height,
          };
        });
      return { pcb, pads };
    };

    for (const name of ["Q1", "Q2", "Q3", "Q4", "Q5", "Q6"]) {
      const { pcb, pads } = getCompPads(name);
      expect(pads).toHaveLength(3);
      const sign = pcb?.rotation === 180 ? -1 : 1;
      const expectedOffsets: Record<number, [number, number]> = {
        1: [-1.2 * sign, 0.95 * sign],
        2: [-1.2 * sign, -0.95 * sign],
        3: [1.2 * sign, 0],
      };
      for (const pad of pads) {
        expect(pad.width).toBeCloseTo(0.8, 2);
        expect(pad.height).toBeCloseTo(0.8, 2);
        const expected = pad.pin ? expectedOffsets[pad.pin] : undefined;
        expect(expected).toBeDefined();
        if (expected) {
          expect(pad.dx).toBeCloseTo(expected[0], 2);
          expect(pad.dy).toBeCloseTo(expected[1], 2);
        }
      }
    }

    for (const { name, expectedRot, cathodeX, anodeX } of [
      { name: "D1", expectedRot: 0, cathodeX: -1.7, anodeX: 1.7 },
      { name: "D2", expectedRot: 180, cathodeX: 1.7, anodeX: -1.7 },
    ]) {
      const { pcb, pads } = getCompPads(name);
      expect(pcb?.rotation).toBe(expectedRot);
      expect(pads).toHaveLength(2);
      for (const pad of pads) {
        expect(pad.width).toBeCloseTo(1.2, 2);
        expect(pad.height).toBeCloseTo(0.95, 2);
      }
      const cathode = pads.find((p) => p.name === "cathode");
      const anode = pads.find((p) => p.name === "anode");
      expect(cathode).toBeDefined();
      expect(anode).toBeDefined();
      if (cathode && anode) {
        expect(cathode.dx).toBeCloseTo(cathodeX, 2);
        expect(cathode.dy).toBeCloseTo(0, 2);
        expect(anode.dx).toBeCloseTo(anodeX, 2);
        expect(anode.dy).toBeCloseTo(0, 2);
      }
    }
  });

  test("verifies JLCPCB EasyEDA CPL rotations and pin-by-pin orientation for all polarized and multi-pin SMT parts", () => {
    const { json, components } = rendered;
    const compBySrc = new Map(
      components.map((c) => [c.source_component_id, c]),
    );
    const pcbComps = json.filter(
      (el): el is Extract<CircuitJson[number], { type: "pcb_component" }> =>
        el.type === "pcb_component",
    );
    const populatedSmt = pcbComps.filter((el) => !el.do_not_place);
    expect(populatedSmt).toHaveLength(29);
    for (const pcb of populatedSmt) {
      const sc = compBySrc.get(pcb.source_component_id);
      const lcsc = sc?.supplier_part_numbers?.jlcpcb?.[0];
      expect(lcsc && lcsc.trim().length > 0).toBe(true);
    }

    const easyEdaPadsByLcsc: Record<
      string,
      Record<number, [number, number]>
    > = {
      C424093: {
        1: [-0.95, -1.158],
        2: [0, -1.158],
        3: [0.95, -1.158],
        4: [0.95, 1.149],
        5: [-0.95, 1.149],
      },
      C47773: {
        1: [-0.95, -1.158],
        2: [0, -1.158],
        3: [0.95, -1.158],
        4: [0.95, 1.149],
        5: [-0.95, 1.149],
      },
      C20917: {
        1: [1.0, -0.95],
        2: [1.0, 0.95],
        3: [-1.0, 0],
      },
      C15127: {
        1: [1.15, -0.95],
        2: [1.15, 0.95],
        3: [-1.15, 0],
      },
      C8598: {
        1: [-1.7, 0],
        2: [1.7, 0],
      },
      C2296: {
        1: [1.05, 0],
        2: [-1.05, 0],
      },
    };

    const auditedParts = [
      { name: "U_CHG", lcsc: "C424093", pcbRot: 0, offset: 270 },
      { name: "U_LDO", lcsc: "C47773", pcbRot: 0, offset: 270 },
      { name: "Q1", lcsc: "C20917", pcbRot: 0, offset: 180 },
      { name: "Q2", lcsc: "C15127", pcbRot: 0, offset: 180 },
      { name: "Q3", lcsc: "C20917", pcbRot: 0, offset: 180 },
      { name: "Q4", lcsc: "C15127", pcbRot: 0, offset: 180 },
      { name: "Q5", lcsc: "C20917", pcbRot: 0, offset: 180 },
      { name: "Q6", lcsc: "C15127", pcbRot: 180, offset: 180 },
      { name: "D1", lcsc: "C8598", pcbRot: 0, offset: 0 },
      { name: "D2", lcsc: "C8598", pcbRot: 180, offset: 0 },
      { name: "LED_CHG", lcsc: "C2296", pcbRot: 0, offset: 180 },
    ];

    for (const part of auditedParts) {
      const comp = components.find((c) => c.name === part.name);
      expect(comp).toBeDefined();
      expect(comp?.supplier_part_numbers?.jlcpcb?.[0]).toBe(part.lcsc);
      const pcb = pcbComps.find(
        (el) => el.source_component_id === comp?.source_component_id,
      );
      expect(pcb).toBeDefined();
      expect(pcb?.rotation).toBe(part.pcbRot);
      if (!comp || !pcb) continue;

      const cplRot = (part.pcbRot + part.offset) % 360;
      const rad = (cplRot * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const refPads = easyEdaPadsByLcsc[part.lcsc];
      expect(refPads).toBeDefined();
      if (!refPads) continue;

      const pcbPorts = new Map(
        json
          .filter(
            (el): el is Extract<CircuitJson[number], { type: "pcb_port" }> =>
              el.type === "pcb_port" &&
              el.pcb_component_id === pcb.pcb_component_id,
          )
          .map((p) => [p.pcb_port_id, p]),
      );
      const srcPorts = new Map(
        json
          .filter(
            (el): el is Extract<CircuitJson[number], { type: "source_port" }> =>
              el.type === "source_port" &&
              el.source_component_id === comp.source_component_id,
          )
          .map((p) => [p.source_port_id, p]),
      );
      const boardPads = json.filter(
        (el): el is Extract<CircuitJson[number], { type: "pcb_smtpad" }> =>
          el.type === "pcb_smtpad" &&
          el.pcb_component_id === pcb.pcb_component_id,
      );
      expect(boardPads).toHaveLength(Object.keys(refPads).length);

      for (const pad of boardPads) {
        if (!("x" in pad) || !("y" in pad)) continue;
        const pp = pad.pcb_port_id ? pcbPorts.get(pad.pcb_port_id) : undefined;
        const sp = pp ? srcPorts.get(pp.source_port_id) : undefined;
        const ref = sp?.pin_number ? refPads[sp.pin_number] : undefined;
        expect(ref).toBeDefined();
        if (!ref) continue;
        const rx = ref[0] * cos - ref[1] * sin;
        const ry = ref[0] * sin + ref[1] * cos;
        const bx = pad.x - pcb.center.x;
        const by = pad.y - pcb.center.y;
        expect(Math.hypot(bx - rx, by - ry)).toBeLessThanOrEqual(0.25);
      }
    }
  });
});
