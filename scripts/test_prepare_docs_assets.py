"""Unit tests for scripts/prepare_docs_assets.py."""

from __future__ import annotations

import csv
import io
import json
from pathlib import Path
import re
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import prepare_docs_assets as pda  # noqa: E402

SAMPLE_INDEX_HTML = """<html>
  <head>
    <meta charset="UTF-8" />
    <title>tscircuit-boards</title>
  </head>
  <body>
    <script>
      window.TSCIRCUIT_USE_RUNFRAME_FOR_CLI = false;
      window.TSCIRCUIT_EXTRA_RUNFRAME_TABS = [];
      window.TSCIRCUIT_RUNFRAME_STATIC_FILE_LIST = [{"filePath":"boards/alpha/index.circuit.tsx","fileStaticAssetUrl":"./boards/alpha/index/circuit.json"},{"filePath":"boards/beta/index.circuit.tsx","fileStaticAssetUrl":"./boards/beta/index/circuit.json"}];
      window.TSCIRCUIT_DEFAULT_MAIN_COMPONENT_PATH = "boards/alpha/index.circuit.tsx";
      window.TSCIRCUIT_PACKAGE_NAME = "tscircuit-boards";
    </script>
    <div id="root">loading...</div>
    <script type="module" src="https://jscdn.tscircuit.com/@tscircuit/runframe/0.0.1/dist/standalone.min.js"></script>
  </body>
</html>
"""

SAMPLE_CIRCUIT_JSON = [
  {
    "type": "source_component",
    "source_component_id": "sc_j1",
    "name": "J1",
    "ftype": "simple_connector",
    "manufacturer_part_number": "S2B-PH-K-S",
    "supplier_part_numbers": {"jlcpcb": ["C173752"]},
  },
  {
    "type": "pcb_component",
    "source_component_id": "sc_j1",
    "do_not_place": True,
  },
  {
    "type": "source_component",
    "source_component_id": "sc_r2",
    "name": "R2",
    "ftype": "simple_resistor",
    "display_resistance": "10kΩ",
    "supplier_part_numbers": {"jlcpcb": ["C17414", "C99999"]},
  },
  {
    "type": "pcb_component",
    "source_component_id": "sc_r2",
    "do_not_place": False,
  },
  {
    "type": "source_component",
    "source_component_id": "sc_r10",
    "name": "R10",
    "ftype": "simple_resistor",
    "display_resistance": "10kΩ",
    "supplier_part_numbers": {"jlcpcb": ["C17414"]},
  },
  {
    "type": "pcb_component",
    "source_component_id": "sc_r10",
    "do_not_place": False,
  },
  {
    "type": "source_component",
    "source_component_id": "sc_q1",
    "name": "Q1",
    "ftype": "simple_mosfet",
    "channel_type": "n",
    "manufacturer_part_number": "AO3400A",
    "supplier_part_numbers": {"jlcpcb": ["C20917"]},
  },
  {
    "type": "pcb_component",
    "source_component_id": "sc_q1",
    "do_not_place": False,
  },
  {
    "type": "source_component",
    "source_component_id": "sc_h1",
    "name": "H1",
    "ftype": "simple_pin_header",
    "pin_count": 7,
    "gender": "female",
  },
  {
    "type": "pcb_component",
    "source_component_id": "sc_h1",
    "do_not_place": True,
  },
]


class PrepareDocsAssetsTests(unittest.TestCase):
  def test_discover_boards_only_returns_dirs_with_board_json(self) -> None:
    with tempfile.TemporaryDirectory() as tmp:
      boards_dir = Path(tmp) / "boards"
      for name, has_manifest in [("beta", True), ("alpha", True), ("wip", False)]:
        d = boards_dir / name
        d.mkdir(parents=True)
        if has_manifest:
          (d / "board.json").write_text('{"name":"x","version":"0.1.0","description":""}')
      self.assertEqual(pda.discover_boards(boards_dir), ["alpha", "beta"])

  def test_build_board_viewer_html_scopes_file_list_default_path_and_title(self) -> None:
    out = pda.build_board_viewer_html(SAMPLE_INDEX_HTML, "beta")
    self.assertIn("<title>beta — tscircuit-boards</title>", out)
    self.assertIn(
      'window.TSCIRCUIT_DEFAULT_MAIN_COMPONENT_PATH = "boards/beta/index.circuit.tsx";',
      out,
    )
    match = re.search(
      r"window\.TSCIRCUIT_RUNFRAME_STATIC_FILE_LIST = (\[.*?\]);",
      out,
    )
    self.assertIsNotNone(match)
    assert match is not None
    files = json.loads(match.group(1))
    self.assertEqual(
      files,
      [
        {
          "filePath": "boards/beta/index.circuit.tsx",
          "fileStaticAssetUrl": "./boards/beta/index/circuit.json",
        }
      ],
    )

  def test_build_board_viewer_html_inserts_default_path_when_missing(self) -> None:
    html_without_default = SAMPLE_INDEX_HTML.replace(
      '      window.TSCIRCUIT_DEFAULT_MAIN_COMPONENT_PATH = "boards/alpha/index.circuit.tsx";\n',
      "",
    )
    out = pda.build_board_viewer_html(html_without_default, "beta")
    self.assertIn(
      'window.TSCIRCUIT_DEFAULT_MAIN_COMPONENT_PATH = "boards/beta/index.circuit.tsx";',
      out,
    )

  def test_extract_bom_rows_groups_and_sorts_populated_before_dnp(self) -> None:
    rows = pda.extract_bom_rows(SAMPLE_CIRCUIT_JSON)
    self.assertEqual(len(rows), 4)
    # Populated first: Q1, then grouped R2 + R10 (natural sort)
    self.assertEqual(rows[0]["designators"], ["Q1"])
    self.assertEqual(rows[0]["type"], "N-MOSFET")
    self.assertFalse(rows[0]["dnp"])

    self.assertEqual(rows[1]["designators"], ["R2", "R10"])
    self.assertEqual(rows[1]["qty"], 2)
    self.assertEqual(rows[1]["value"], "10kΩ")
    self.assertEqual(rows[1]["jlcpcb"], "C17414")
    self.assertFalse(rows[1]["dnp"])

    # DNP sorted at bottom: H1, J1
    self.assertEqual(rows[2]["designators"], ["H1"])
    self.assertEqual(rows[2]["value"], "1x7 female")
    self.assertTrue(rows[2]["dnp"])

    self.assertEqual(rows[3]["designators"], ["J1"])
    self.assertEqual(rows[3]["mpn"], "S2B-PH-K-S")
    self.assertTrue(rows[3]["dnp"])

  def test_render_bom_markdown_and_csv_include_summary_links_and_dnp(self) -> None:
    rows = pda.extract_bom_rows(SAMPLE_CIRCUIT_JSON)
    md = pda.render_bom_markdown(rows)
    self.assertIn("Total: **5** components (**3** populated, **2** DNP).", md)
    self.assertIn("| `R2`, `R10` | 2 | Resistor | 10kΩ | — | [`C17414`](https://jlcpcb.com/parts/componentSearch?searchTxt=C17414) | No |", md)
    self.assertIn("| `J1` | 1 | Connector | — | `S2B-PH-K-S` | [`C173752`](https://jlcpcb.com/parts/componentSearch?searchTxt=C173752) | **Yes** |", md)

    parsed = list(csv.reader(io.StringIO(pda.render_bom_csv(rows))))
    self.assertEqual(
      parsed[0], ["Designators", "Qty", "Type", "Value", "MPN", "JLCPCB", "DNP"]
    )
    self.assertEqual(len(parsed), 5)
    self.assertEqual(parsed[2], ["R2, R10", "2", "Resistor", "10kΩ", "", "C17414", "No"])
    self.assertEqual(parsed[4], ["J1", "1", "Connector", "", "S2B-PH-K-S", "C173752", "Yes"])

  def test_prepare_docs_assets_copies_diagrams_boms_and_viewer_files(self) -> None:
    with tempfile.TemporaryDirectory() as tmp:
      root = Path(tmp)
      (root / "dist").mkdir()
      (root / "dist" / "index.html").write_text(SAMPLE_INDEX_HTML, encoding="utf-8")
      (root / "dist" / "standalone.min.js").write_text("console.log('ok');", encoding="utf-8")

      for board in ("alpha", "beta"):
        bdir = root / "boards" / board
        bdir.mkdir(parents=True)
        (bdir / "board.json").write_text(
          json.dumps({"name": board, "version": "0.1.0", "description": board}),
          encoding="utf-8",
        )
        ddir = root / "dist" / "boards" / board / "index"
        ddir.mkdir(parents=True)
        (ddir / "pcb.svg").write_text(f"<svg>{board}-pcb</svg>", encoding="utf-8")
        (ddir / "schematic.svg").write_text(f"<svg>{board}-sch</svg>", encoding="utf-8")
        (ddir / "3d.png").write_bytes(b"PNGDATA")
        (ddir / "circuit.json").write_text(json.dumps(SAMPLE_CIRCUIT_JSON), encoding="utf-8")

      boards = pda.prepare_docs_assets(root)
      self.assertEqual(boards, ["alpha", "beta"])

      self.assertTrue((root / "docs" / "viewer" / "index.html").is_file())
      self.assertTrue((root / "docs" / "viewer" / "standalone.min.js").is_file())
      for board in ("alpha", "beta"):
        self.assertEqual(
          (root / "docs" / "assets" / "boards" / board / "pcb.svg").read_text(),
          f"<svg>{board}-pcb</svg>",
        )
        self.assertTrue((root / "docs" / "assets" / "boards" / board / "schematic.svg").is_file())
        self.assertTrue((root / "docs" / "assets" / "boards" / board / "3d.png").is_file())
        self.assertTrue((root / "dist" / "boards" / board / "index" / "bom.md").is_file())
        self.assertTrue((root / "docs" / "assets" / "boards" / board / "bom.csv").is_file())
        self.assertTrue((root / "docs" / "viewer" / "boards" / board / "index" / "circuit.json").is_file())
        viewer_html = (root / "docs" / "viewer" / f"{board}.html").read_text()
        self.assertIn(f"<title>{board} — tscircuit-boards</title>", viewer_html)
        self.assertIn(f"boards/{board}/index.circuit.tsx", viewer_html)


if __name__ == "__main__":
  unittest.main()
