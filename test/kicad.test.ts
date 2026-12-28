import { describe, expect, test } from "bun:test";
import {
  createKicadFootprintResolver,
  isLocalKicadAvailable,
  normalizeKicadFootprintName,
} from "./kicad";

describe("local KiCad footprint resolver", () => {
  test("normalizeKicadFootprintName normalizes valid names and strips suffixes", () => {
    expect(
      normalizeKicadFootprintName(
        "Connector_JST/JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal",
      ),
    ).toEqual({
      lib: "Connector_JST",
      name: "JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal",
      normalized: "Connector_JST/JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal",
    });

    expect(
      normalizeKicadFootprintName(
        "Connector_JST.pretty/JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal.kicad_mod",
      ),
    ).toEqual({
      lib: "Connector_JST",
      name: "JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal",
      normalized: "Connector_JST/JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal",
    });
  });

  test("normalizeKicadFootprintName rejects malformed and traversal paths", () => {
    expect(() => normalizeKicadFootprintName("NoSlash")).toThrow();
    expect(() => normalizeKicadFootprintName("a/b/c")).toThrow();
    expect(() => normalizeKicadFootprintName("../etc/passwd")).toThrow();
    expect(() => normalizeKicadFootprintName("lib/..")).toThrow();
    expect(() => normalizeKicadFootprintName("/name")).toThrow();
    expect(() => normalizeKicadFootprintName("lib/")).toThrow();
  });

  test("resolves JST_PH_S2B-PH-K locally when KiCad libraries are installed", async () => {
    if (!isLocalKicadAvailable()) return;

    const resolver = createKicadFootprintResolver();
    const res = await resolver(
      "Connector_JST/JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal",
    );

    const holes = res.footprintCircuitJson.filter(
      (el) => el.type === "pcb_plated_hole",
    );
    expect(holes).toHaveLength(2);
    expect(holes.map((h) => h.x)).toEqual([0, 2]);
    expect(res.cadModel.stepUrl).toStartWith("file://");
    expect(res.cadModel.stepUrl).toContain(
      "JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal.step",
    );
    expect(res.cadModel.wrlUrl).toStartWith("file://");
    expect(res.cadModel.wrlUrl).toContain(
      "JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal.wrl",
    );
  });

  test("falls back to kicad-mod-cache CDN when local footprints dir is absent", async () => {
    const requestedUrls: string[] = [];
    const mockFetch = (async (input: string | URL | Request) => {
      requestedUrls.push(String(input));
      return new Response(
        JSON.stringify([
          { type: "pcb_silkscreen_text", text: "REF**" },
          { type: "pcb_silkscreen_text", text: "DROP_ME" },
        ]),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as typeof fetch;

    const resolver = createKicadFootprintResolver({
      footprintsDir: "/nonexistent/kicad/footprints",
      modelsDir: "/nonexistent/kicad/3dmodels",
      fetchFn: mockFetch,
    });

    const res = await resolver(
      "Connector_JST/JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal",
    );

    expect(requestedUrls).toEqual([
      "https://kicad-mod-cache.tscircuit.com/Connector_JST/JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal.circuit.json",
    ]);
    expect(res.footprintCircuitJson).toHaveLength(1);
    expect(res.cadModel).toEqual({
      stepUrl:
        "https://kicad-mod-cache.tscircuit.com/Connector_JST/JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal.step",
      wrlUrl:
        "https://kicad-mod-cache.tscircuit.com/Connector_JST/JST_PH_S2B-PH-K_1x02_P2.00mm_Horizontal.wrl",
    });
  });
});
