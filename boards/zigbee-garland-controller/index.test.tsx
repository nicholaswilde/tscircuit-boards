import { describe, expect, test } from "bun:test";
import { renderCircuit } from "../../test/helpers";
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
  test("compiles with zero circuit errors and passes DRC checks", async () => {
    const { json, errors, drcErrors } = await renderCircuit(<Board />);
    expect(errors).toEqual([]);
    expect(drcErrors).toEqual([]);
    const warningTypes = new Set([
      "source_unnamed_trace_warning",
      "source_pin_missing_trace_warning",
      "schematic_missing_sheet_warning",
      "schematic_element_outside_sheet_warning",
    ]);
    expect(json.filter((el) => warningTypes.has(el.type))).toEqual([]);
    const sheet = json.find((el) => el.type === "schematic_sheet");
    expect(sheet).toBeDefined();
    const schComponents = json.filter(
      (el) => el.type === "schematic_component",
    );
    expect(schComponents.length).toBeGreaterThan(0);
    if (sheet && sheet.type === "schematic_sheet") {
      for (const comp of schComponents) {
        expect(comp.schematic_sheet_id).toBe(sheet.schematic_sheet_id);
      }
    }
  });

  test("meets board dimension constraints (45mm x 35mm)", async () => {
    const { board } = await renderCircuit(<Board />);
    expect(board).toBeDefined();
    expect(board?.width).toBe(45);
    expect(board?.height).toBe(35);
  });

  test("renders board title and version on top silkscreen clear of mounting holes", async () => {
    const { json } = await renderCircuit(<Board />);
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

  test("places four M3 non-plated corner mounting holes with 3.5mm edge inset and 6mm standoff clearance", async () => {
    const { json } = await renderCircuit(<Board />);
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
    expect(byName.SW1).toMatchObject({
      ftype: "simple_switch",
      manufacturer_part_number: "PZ254V-11-02P",
      supplier_part_numbers: { jlcpcb: ["C492401"] },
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

  test("orients J_BAT JST-PH connector side-entry from left edge as DNP", async () => {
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
      expect(pcbComp.do_not_place).toBe(true);
    }

    const cadComp = json.find(
      (el) =>
        el.type === "cad_component" &&
        el.source_component_id === jBat?.source_component_id,
    );
    expect(cadComp).toBeUndefined();
  });

  test("orients J_LED screw terminal side-entry from right edge at 3.5mm pitch as DNP", async () => {
    const { json, components } = await renderCircuit(<Board />);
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

  test("places SW2 right-angle LED cutoff slide switch along bottom edge at 2.0mm pitch as DNP", async () => {
    const { json, components } = await renderCircuit(<Board />);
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

  test("places XIAO female headers at 15.24mm row spacing and 2.54mm pitch as DNP", async () => {
    const { json, components } = await renderCircuit(<Board />);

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

  test("populates only SMT components (marks all THT parts DNP for Grid Proto)", async () => {
    const { json, components } = await renderCircuit(<Board />);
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
});
