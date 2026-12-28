import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { KicadFootprintToCircuitJsonConverter } from "kicad-to-circuit-json";

const DEFAULT_KICAD_FOOTPRINTS_DIR = "/usr/share/kicad/footprints";
const DEFAULT_KICAD_3DMODELS_DIR = "/usr/share/kicad/3dmodels";
const KICAD_FOOTPRINT_CACHE_URL = "https://kicad-mod-cache.tscircuit.com";

export interface KicadFootprintResolverOptions {
  footprintsDir?: string;
  modelsDir?: string;
  cacheUrl?: string;
  fetchFn?: typeof fetch;
}

export function normalizeKicadFootprintName(footprintName: string): {
  lib: string;
  name: string;
  normalized: string;
} {
  const parts = footprintName.split("/");
  if (parts.length !== 2) {
    throw new Error(
      `Invalid KiCad footprint name "${footprintName}": expected "<library>/<footprint>".`,
    );
  }
  const rawLib = parts[0]?.trim() ?? "";
  const rawName = parts[1]?.trim() ?? "";
  const lib = rawLib.replace(/\.pretty$/, "");
  const name = rawName.replace(/\.kicad_mod$/, "");

  if (
    !lib ||
    !name ||
    lib === "." ||
    lib === ".." ||
    name === "." ||
    name === ".." ||
    lib.includes("\\") ||
    name.includes("\\")
  ) {
    throw new Error(
      `Invalid KiCad footprint name "${footprintName}": unsafe or empty segment.`,
    );
  }

  return { lib, name, normalized: `${lib}/${name}` };
}

export function isLocalKicadAvailable(
  footprintsDir = process.env.KICAD_FOOTPRINTS_DIR ??
    DEFAULT_KICAD_FOOTPRINTS_DIR,
): boolean {
  return existsSync(footprintsDir);
}

function filterKicadSilkscreen<T>(elements: T[]): T[] {
  return elements.filter((el) => {
    if (
      typeof el === "object" &&
      el !== null &&
      "type" in el &&
      el.type === "pcb_silkscreen_text"
    ) {
      return "text" in el && el.text === "REF**";
    }
    return true;
  });
}

export function createKicadFootprintResolver(
  options: KicadFootprintResolverOptions = {},
) {
  const footprintsDir =
    options.footprintsDir ??
    process.env.KICAD_FOOTPRINTS_DIR ??
    DEFAULT_KICAD_FOOTPRINTS_DIR;
  const modelsDir =
    options.modelsDir ??
    process.env.KICAD_3DMODELS_DIR ??
    DEFAULT_KICAD_3DMODELS_DIR;
  const cacheUrl = options.cacheUrl ?? KICAD_FOOTPRINT_CACHE_URL;
  const fetchFn = options.fetchFn ?? fetch;

  return async (footprintName: string) => {
    const { lib, name, normalized } =
      normalizeKicadFootprintName(footprintName);
    const modPath = join(footprintsDir, `${lib}.pretty`, `${name}.kicad_mod`);
    const baseUrl = `${cacheUrl}/${normalized}`;

    if (existsSync(modPath)) {
      const modContent = readFileSync(modPath, "utf8");
      const converter = new KicadFootprintToCircuitJsonConverter();
      converter.addFile(`${name}.kicad_mod`, modContent);
      converter.runUntilFinished();
      const raw = converter.getOutput();
      const footprintCircuitJson = filterKicadSilkscreen(
        Array.isArray(raw) ? raw : [raw],
      );

      const stepPath = join(modelsDir, `${lib}.3dshapes`, `${name}.step`);
      const wrlPath = join(modelsDir, `${lib}.3dshapes`, `${name}.wrl`);

      return {
        footprintCircuitJson,
        cadModel: {
          stepUrl: existsSync(stepPath)
            ? pathToFileURL(stepPath).href
            : `${baseUrl}.step`,
          wrlUrl: existsSync(wrlPath)
            ? pathToFileURL(wrlPath).href
            : `${baseUrl}.wrl`,
        },
      };
    }

    const circuitJsonUrl = `${baseUrl}.circuit.json`;
    const res = await fetchFn(circuitJsonUrl);
    if (!res.ok) {
      const bodyPreview = (await res.text()).slice(0, 200);
      throw new Error(
        `Failed to load KiCad footprint "${normalized}" from ${circuitJsonUrl} (HTTP ${res.status}). ${bodyPreview}`,
      );
    }

    const raw: unknown = await res.json();
    const footprintCircuitJson = filterKicadSilkscreen(
      Array.isArray(raw) ? raw : [raw],
    );

    return {
      footprintCircuitJson,
      cadModel: {
        stepUrl: `${baseUrl}.step`,
        wrlUrl: `${baseUrl}.wrl`,
      },
    };
  };
}
