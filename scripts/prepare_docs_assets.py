#!/usr/bin/env python3
"""Prepare static board diagrams, BOM files, and per-board interactive viewer pages for Zensical."""

from __future__ import annotations

import argparse
import csv
import html
import io
import json
from pathlib import Path
import re
import shutil
import sys
from typing import Any

STATIC_FILE_LIST_RE = re.compile(
  r"window\.TSCIRCUIT_RUNFRAME_STATIC_FILE_LIST\s*=\s*.*?;"
)
DEFAULT_MAIN_COMPONENT_RE = re.compile(
  r"window\.TSCIRCUIT_DEFAULT_MAIN_COMPONENT_PATH\s*=\s*.*?;"
)
TITLE_RE = re.compile(r"<title>.*?</title>", re.DOTALL)
NATURAL_SORT_RE = re.compile(r"(\d+)")

BOARD_PREVIEW_FILES = ("pcb.svg", "schematic.svg", "3d.png")
JLCPCB_SEARCH_URL = "https://jlcpcb.com/parts/componentSearch?searchTxt="

FTYPE_LABELS = {
  "simple_resistor": "Resistor",
  "simple_capacitor": "Capacitor",
  "simple_inductor": "Inductor",
  "simple_diode": "Diode",
  "simple_led": "LED",
  "simple_chip": "IC",
  "simple_connector": "Connector",
  "simple_pin_header": "Pin Header",
  "simple_switch": "Switch",
  "simple_push_button": "Push Button",
  "simple_transistor": "Transistor",
  "simple_crystal": "Crystal",
  "simple_fuse": "Fuse",
}


def discover_boards(boards_dir: Path) -> list[str]:
  """Return sorted board directory names containing board.json."""
  if not boards_dir.is_dir():
    return []
  return sorted(
    entry.name
    for entry in boards_dir.iterdir()
    if entry.is_dir() and (entry / "board.json").is_file()
  )


def _natural_key(value: str) -> list[int | str]:
  return [
    int(part) if part.isdigit() else part.lower()
    for part in NATURAL_SORT_RE.split(value)
  ]


def _component_type_label(comp: dict[str, Any]) -> str:
  ftype = str(comp.get("ftype") or "")
  if ftype == "simple_mosfet":
    channel = str(comp.get("channel_type") or "").upper()
    return f"{channel}-MOSFET" if channel in ("N", "P") else "MOSFET"
  if ftype in FTYPE_LABELS:
    return FTYPE_LABELS[ftype]
  return ftype.removeprefix("simple_").replace("_", " ").title() or "Part"


def _component_value(comp: dict[str, Any]) -> str:
  for key in (
    "display_resistance",
    "display_capacitance",
    "display_inductance",
    "display_value",
    "color",
  ):
    val = comp.get(key)
    if val:
      return str(val)
  standard = comp.get("standard")
  if standard:
    return str(standard).replace("_", "-").upper()
  if comp.get("ftype") == "simple_pin_header" and comp.get("pin_count"):
    gender = str(comp.get("gender") or "").strip()
    base = f"1x{comp['pin_count']}"
    return f"{base} {gender}" if gender else base
  return ""


def extract_bom_rows(circuit_json: list[dict[str, Any]]) -> list[dict[str, Any]]:
  """Extract grouped, sorted BOM rows (including DNP parts) from Circuit JSON."""
  pcb_by_src = {
    el["source_component_id"]: el
    for el in circuit_json
    if el.get("type") == "pcb_component" and el.get("source_component_id")
  }

  groups: dict[tuple[bool, str, str, str, str], list[str]] = {}
  for comp in circuit_json:
    if comp.get("type") != "source_component":
      continue
    name = str(comp.get("name") or "")
    if not name:
      continue
    pcb = pcb_by_src.get(comp.get("source_component_id"), {})
    dnp = bool(pcb.get("do_not_place", False))
    type_label = _component_type_label(comp)
    value = _component_value(comp)
    mpn = str(comp.get("manufacturer_part_number") or "").strip()
    jlc_list = (comp.get("supplier_part_numbers") or {}).get("jlcpcb") or []
    jlcpcb = str(jlc_list[0]).strip() if jlc_list else ""
    key = (dnp, type_label, value, mpn, jlcpcb)
    groups.setdefault(key, []).append(name)

  rows: list[dict[str, Any]] = []
  for (dnp, type_label, value, mpn, jlcpcb), designators in groups.items():
    sorted_designators = sorted(designators, key=_natural_key)
    rows.append(
      {
        "designators": sorted_designators,
        "qty": len(sorted_designators),
        "type": type_label,
        "value": value,
        "mpn": mpn,
        "jlcpcb": jlcpcb,
        "dnp": dnp,
      }
    )

  rows.sort(
    key=lambda row: (row["dnp"], _natural_key(row["designators"][0]))
  )
  return rows


def render_bom_markdown(rows: list[dict[str, Any]]) -> str:
  """Render BOM rows as a summary line plus single Markdown table."""
  total = sum(row["qty"] for row in rows)
  dnp_count = sum(row["qty"] for row in rows if row["dnp"])
  populated = total - dnp_count
  lines = [
    f"Total: **{total}** components (**{populated}** populated, **{dnp_count}** DNP).",
    "",
    "| Designators | Qty | Type | Value | MPN | JLCPCB | DNP |",
    "| --- | ---: | --- | --- | --- | --- | --- |",
  ]
  for row in rows:
    designators = ", ".join(f"`{name}`" for name in row["designators"])
    value = row["value"] or "—"
    mpn = f"`{row['mpn']}`" if row["mpn"] else "—"
    jlcpcb = (
      f"[`{row['jlcpcb']}`]({JLCPCB_SEARCH_URL}{row['jlcpcb']})"
      if row["jlcpcb"]
      else "—"
    )
    dnp = "**Yes**" if row["dnp"] else "No"
    lines.append(
      f"| {designators} | {row['qty']} | {row['type']} | {value} | {mpn} | {jlcpcb} | {dnp} |"
    )
  return "\n".join(lines) + "\n"


def render_bom_csv(rows: list[dict[str, Any]]) -> str:
  """Render BOM rows as RFC 4180 CSV."""
  buf = io.StringIO()
  writer = csv.writer(buf, lineterminator="\n")
  writer.writerow(["Designators", "Qty", "Type", "Value", "MPN", "JLCPCB", "DNP"])
  for row in rows:
    writer.writerow(
      [
        ", ".join(row["designators"]),
        row["qty"],
        row["type"],
        row["value"],
        row["mpn"],
        row["jlcpcb"],
        "Yes" if row["dnp"] else "No",
      ]
    )
  return buf.getvalue()


def _serialize_js_value(value: object) -> str:
  return (
    json.dumps(value)
    .replace("<", "\\u003c")
    .replace("\u2028", "\\u2028")
    .replace("\u2029", "\\u2029")
  )


def build_board_viewer_html(index_html: str, board_name: str) -> str:
  """Return a standalone viewer HTML scoped to a single board."""
  main_path = f"boards/{board_name}/index.circuit.tsx"
  circuit_url = f"./boards/{board_name}/index/circuit.json"
  file_list_js = (
    "window.TSCIRCUIT_RUNFRAME_STATIC_FILE_LIST = "
    f"{_serialize_js_value([{'filePath': main_path, 'fileStaticAssetUrl': circuit_url}])};"
  )
  default_path_js = (
    "window.TSCIRCUIT_DEFAULT_MAIN_COMPONENT_PATH = "
    f"{_serialize_js_value(main_path)};"
  )

  if not STATIC_FILE_LIST_RE.search(index_html):
    raise ValueError(
      "Could not find window.TSCIRCUIT_RUNFRAME_STATIC_FILE_LIST in dist/index.html"
    )
  result = STATIC_FILE_LIST_RE.sub(lambda _: file_list_js, index_html, count=1)

  if DEFAULT_MAIN_COMPONENT_RE.search(result):
    result = DEFAULT_MAIN_COMPONENT_RE.sub(
      lambda _: default_path_js, result, count=1
    )
  else:
    result = result.replace(
      file_list_js,
      f"{file_list_js}\n        {default_path_js}",
      1,
    )

  title = html.escape(f"{board_name} — tscircuit-boards")
  if TITLE_RE.search(result):
    result = TITLE_RE.sub(lambda _: f"<title>{title}</title>", result, count=1)
  return result


def prepare_docs_assets(root_dir: Path) -> list[str]:
  """Copy generated diagrams, build BOMs, and create per-board interactive viewer HTML files."""
  boards_dir = root_dir / "boards"
  dist_dir = root_dir / "dist"
  docs_dir = root_dir / "docs"
  assets_out = docs_dir / "assets" / "boards"
  viewer_out = docs_dir / "viewer"

  boards = discover_boards(boards_dir)
  if not boards:
    raise FileNotFoundError(
      f"No boards with board.json found under {boards_dir}"
    )

  dist_index = dist_dir / "index.html"
  if not dist_index.is_file():
    raise FileNotFoundError(
      f"Missing {dist_index}. Run 'bunx tsci build --all-images --site --use-cdn-javascript' first."
    )

  for board in boards:
    board_dist = dist_dir / "boards" / board / "index"
    for filename in (*BOARD_PREVIEW_FILES, "circuit.json"):
      required = board_dist / filename
      if not required.is_file():
        raise FileNotFoundError(
          f"Missing {required}. Run 'bunx tsci build --all-images --site --use-cdn-javascript' first."
        )

  if assets_out.exists():
    shutil.rmtree(assets_out)
  if viewer_out.exists():
    shutil.rmtree(viewer_out)

  assets_out.mkdir(parents=True, exist_ok=True)
  viewer_out.mkdir(parents=True, exist_ok=True)

  index_html = dist_index.read_text(encoding="utf-8")
  shutil.copy2(dist_index, viewer_out / "index.html")

  standalone_js = dist_dir / "standalone.min.js"
  if standalone_js.is_file():
    shutil.copy2(standalone_js, viewer_out / "standalone.min.js")

  for board in boards:
    board_dist = dist_dir / "boards" / board / "index"
    board_assets = assets_out / board
    board_assets.mkdir(parents=True, exist_ok=True)
    for filename in BOARD_PREVIEW_FILES:
      shutil.copy2(board_dist / filename, board_assets / filename)

    circuit_path = board_dist / "circuit.json"
    circuit_json = json.loads(circuit_path.read_text(encoding="utf-8"))
    bom_rows = extract_bom_rows(circuit_json)
    (board_dist / "bom.md").write_text(
      render_bom_markdown(bom_rows), encoding="utf-8"
    )
    (board_assets / "bom.csv").write_text(
      render_bom_csv(bom_rows), encoding="utf-8"
    )

    board_viewer_data = viewer_out / "boards" / board / "index"
    board_viewer_data.mkdir(parents=True, exist_ok=True)
    shutil.copy2(circuit_path, board_viewer_data / "circuit.json")

    viewer_html = build_board_viewer_html(index_html, board)
    (viewer_out / f"{board}.html").write_text(viewer_html, encoding="utf-8")

  return boards


def main(argv: list[str] | None = None) -> int:
  parser = argparse.ArgumentParser(description=__doc__)
  parser.add_argument(
    "--root",
    type=Path,
    default=Path(__file__).resolve().parent.parent,
    help="Repository root directory",
  )
  args = parser.parse_args(argv)
  try:
    boards = prepare_docs_assets(args.root.resolve())
  except (FileNotFoundError, ValueError) as exc:
    print(f"error: {exc}", file=sys.stderr)
    return 1
  print(f"Prepared docs assets and viewers for {len(boards)} board(s): {', '.join(boards)}")
  return 0


if __name__ == "__main__":
  raise SystemExit(main())
