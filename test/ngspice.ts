import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  eecircuitResultToSimulationGraphs,
  rewritePspiceCompatibilitySyntax,
  simulationGraphsToCircuitJson,
} from "@tscircuit/ngspice-spice-engine";

export type RawResult = Parameters<typeof eecircuitResultToSimulationGraphs>[0];
type VarType = "voltage" | "current" | "time" | "frequency" | "notype";

function normalizeVarType(raw: string | undefined): VarType {
  switch (raw) {
    case "voltage":
    case "current":
    case "time":
    case "frequency":
      return raw;
    default:
      return "notype";
  }
}

export function isNgspiceAvailable(): boolean {
  return Bun.which("ngspice") !== null;
}

export function parseAsciiRaw(rawText: string): RawResult {
  const lines = rawText.split(/\r?\n/);
  let header = "";
  let isComplex = false;
  let numVariables = 0;
  let numPoints = 0;
  const varMeta: Array<{ name: string; type: VarType }> = [];

  let i = 0;
  for (; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (line.startsWith("Title:")) {
      header = line.slice(6).trim();
    } else if (line.startsWith("Flags:")) {
      isComplex = line.includes("complex");
    } else if (line.startsWith("No. Variables:")) {
      numVariables = Number(line.split(":")[1]?.trim() ?? 0);
    } else if (line.startsWith("No. Points:")) {
      numPoints = Number(line.split(":")[1]?.trim() ?? 0);
    } else if (line.trim() === "Variables:") {
      i++;
      for (let v = 0; v < numVariables && i < lines.length; v++, i++) {
        const parts = (lines[i] ?? "").trim().split(/\s+/);
        varMeta.push({
          name: parts[1] ?? `v${v}`,
          type: normalizeVarType(parts[2]),
        });
      }
      i--;
    } else if (line.trim() === "Values:") {
      i++;
      break;
    }
  }

  const tokens = lines.slice(i).join(" ").trim().split(/\s+/).filter(Boolean);
  const variableNames = varMeta.map((v) => v.name);

  if (isComplex) {
    const data = varMeta.map((meta) => ({
      name: meta.name,
      type: meta.type,
      values: [] as Array<{ real: number; img: number }>,
    }));
    let t = 0;
    for (let p = 0; p < numPoints && t < tokens.length; p++) {
      t++; // skip point index
      for (let v = 0; v < numVariables && t < tokens.length; v++, t++) {
        const [reStr, imStr] = (tokens[t] ?? "0,0").split(",");
        data[v]?.values.push({
          real: Number(reStr),
          img: Number(imStr ?? 0),
        });
      }
    }
    return {
      header,
      numVariables,
      variableNames,
      numPoints,
      dataType: "complex",
      data,
    };
  }

  const data = varMeta.map((meta) => ({
    name: meta.name,
    type: meta.type,
    values: [] as number[],
  }));
  let t = 0;
  for (let p = 0; p < numPoints && t < tokens.length; p++) {
    t++; // skip point index
    for (let v = 0; v < numVariables && t < tokens.length; v++, t++) {
      data[v]?.values.push(Number(tokens[t]));
    }
  }
  return {
    header,
    numVariables,
    variableNames,
    numPoints,
    dataType: "real",
    data,
  };
}

export function createLocalNgspiceEngine() {
  return {
    async simulate(spiceString: string) {
      if (!isNgspiceAvailable()) {
        throw new Error("ngspice binary not found in PATH.");
      }
      const dir = mkdtempSync(join(tmpdir(), "tscircuit-ngspice-"));
      try {
        const cirPath = join(dir, "circuit.cir");
        const rawPath = join(dir, "out.raw");
        await Bun.write(cirPath, rewritePspiceCompatibilitySyntax(spiceString));

        const proc = Bun.spawnSync(["ngspice", "-b", "-r", rawPath, cirPath], {
          env: { ...process.env, SPICE_ASCIIRAWFILE: "1" },
        });
        if (proc.exitCode !== 0) {
          const detail =
            proc.stderr.toString().trim() || proc.stdout.toString().trim();
          throw new Error(`ngspice exited ${proc.exitCode}: ${detail}`);
        }

        const rawFile = Bun.file(rawPath);
        if (!(await rawFile.exists())) {
          throw new Error("ngspice produced no rawfile output.");
        }
        const rawText = await rawFile.text();
        if (!rawText.trim()) {
          throw new Error("ngspice produced empty rawfile output.");
        }

        const result = parseAsciiRaw(rawText);
        if (result.numPoints === 0) {
          throw new Error("ngspice simulation returned zero data points.");
        }

        const graphs = eecircuitResultToSimulationGraphs(result, spiceString);
        const simulationResultCircuitJson = simulationGraphsToCircuitJson(
          graphs,
          spiceString,
        );
        return {
          engineVersionString: "ngspice-local",
          simulationResultCircuitJson,
        };
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  };
}
