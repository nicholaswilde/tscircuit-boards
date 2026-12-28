import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const BOARDS_DIR = join(import.meta.dir, "..", "boards");
const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

const boardDirs = readdirSync(BOARDS_DIR, { withFileTypes: true })
  .filter(
    (entry) =>
      entry.isDirectory() &&
      existsSync(join(BOARDS_DIR, entry.name, "index.circuit.tsx")),
  )
  .map((entry) => entry.name)
  .sort();

describe("board.json manifests", () => {
  test("discovers at least one board", () => {
    expect(boardDirs.length).toBeGreaterThan(0);
  });

  for (const board of boardDirs) {
    test(`${board}/board.json is valid`, () => {
      const manifestPath = join(BOARDS_DIR, board, "board.json");
      expect(existsSync(manifestPath)).toBe(true);

      const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
        name?: unknown;
        version?: unknown;
        description?: unknown;
      };

      expect(manifest.name).toBe(board);
      expect(typeof manifest.version).toBe("string");
      expect(SEMVER_RE.test(manifest.version as string)).toBe(true);
      expect(typeof manifest.description).toBe("string");
    });
  }
});
