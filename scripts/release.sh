#!/usr/bin/env bash
set -euo pipefail

DRY_RUN=0
POSITIONAL=()

for arg in "$@"; do
  case "$arg" in
    --dry-run)
      DRY_RUN=1
      ;;
    -h|--help)
      cat << 'USAGE'
Usage: ./scripts/release.sh [--dry-run] <board> [patch|minor|major|<version>]

If <board> is omitted or the first argument is a bump action (patch|minor|major|<version>),
BOARD from the environment is used.
USAGE
      exit 0
      ;;
    *)
      POSITIONAL+=("$arg")
      ;;
  esac
done

is_action() {
  case "$1" in
    patch|minor|major|v[0-9]*|[0-9]*)
      return 0
      ;;
    *)
      return 1
      ;;
  esac
}

BOARD_ARG=""
ACTION=""

if [ "${#POSITIONAL[@]}" -eq 0 ]; then
  BOARD_ARG="${BOARD:-}"
elif [ "${#POSITIONAL[@]}" -eq 1 ]; then
  if [ -d "boards/${POSITIONAL[0]}" ]; then
    BOARD_ARG="${POSITIONAL[0]}"
  elif is_action "${POSITIONAL[0]}" && [ -n "${BOARD:-}" ]; then
    BOARD_ARG="$BOARD"
    ACTION="${POSITIONAL[0]}"
  else
    BOARD_ARG="${POSITIONAL[0]}"
  fi
else
  BOARD_ARG="${POSITIONAL[0]}"
  ACTION="${POSITIONAL[1]}"
  if [ "${#POSITIONAL[@]}" -gt 2 ]; then
    echo "Error: Too many positional arguments." >&2
    exit 1
  fi
fi

if [ -z "$BOARD_ARG" ]; then
  echo "Error: No board specified and BOARD is not set." >&2
  exit 1
fi

BOARD="$BOARD_ARG"
BOARD_DIR="boards/${BOARD}"
BOARD_FILE="${BOARD_DIR}/index.circuit.tsx"
BOARD_JSON="${BOARD_DIR}/board.json"

if [ ! -f "$BOARD_FILE" ]; then
  echo "Error: Board entrypoint not found: ${BOARD_FILE}" >&2
  exit 1
fi

if [ ! -f "$BOARD_JSON" ]; then
  echo "Error: Board manifest not found: ${BOARD_JSON}" >&2
  exit 1
fi

CURRENT_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [ "$CURRENT_BRANCH" != "main" ]; then
  if [ "$DRY_RUN" -eq 1 ]; then
    echo "Warning: Current branch is '${CURRENT_BRANCH}' (real release requires 'main')." >&2
  else
    echo "Error: Releases must be cut from 'main' (current branch: '${CURRENT_BRANCH}')." >&2
    exit 1
  fi
fi

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  if [ "$DRY_RUN" -eq 1 ]; then
    echo "Warning: Working tree has uncommitted changes to tracked files." >&2
  else
    echo "Error: Working tree has uncommitted changes to tracked files." >&2
    exit 1
  fi
fi

if [ "$DRY_RUN" -eq 0 ]; then
  echo "Fetching latest tags and commits from origin..."
  git fetch --tags origin
  git pull --rebase origin main
fi

CURRENT_VER="$(bun -e 'const m = await Bun.file(process.argv[1]).json(); console.log(m.version);' "$BOARD_JSON")"
LATEST_TAG="$(git tag -l "${BOARD}/v*" --sort=-v:refname | head -n 1 || true)"

if [ -n "$LATEST_TAG" ]; then
  BASE_VER="${LATEST_TAG#"${BOARD}/v"}"
else
  BASE_VER="$CURRENT_VER"
fi

BASE_CORE="${BASE_VER%%-*}"
IFS='.' read -ra VER_PARTS <<< "$BASE_CORE"
MAJOR="${VER_PARTS[0]:-0}"
MINOR="${VER_PARTS[1]:-0}"
PATCH="${VER_PARTS[2]:-0}"

if [ -z "$ACTION" ]; then
  if [ -z "$LATEST_TAG" ]; then
    NEW_VER="$CURRENT_VER"
  else
    NEW_VER="${MAJOR}.${MINOR}.$((PATCH + 1))"
  fi
else
  case "$ACTION" in
    major)
      NEW_VER="$((MAJOR + 1)).0.0"
      ;;
    minor)
      NEW_VER="${MAJOR}.$((MINOR + 1)).0"
      ;;
    patch)
      NEW_VER="${MAJOR}.${MINOR}.$((PATCH + 1))"
      ;;
    v*)
      NEW_VER="${ACTION#v}"
      ;;
    [0-9]*)
      NEW_VER="$ACTION"
      ;;
    *)
      echo "Error: Unknown release action '${ACTION}'. Use: patch, minor, major, or explicit semver (e.g. 0.2.0)." >&2
      exit 1
      ;;
  esac
fi

if [[ ! "$NEW_VER" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]]; then
  echo "Error: Invalid semver version '${NEW_VER}'." >&2
  exit 1
fi

NEW_TAG="${BOARD}/v${NEW_VER}"

if git rev-parse "$NEW_TAG" >/dev/null 2>&1; then
  echo "Error: Git tag '${NEW_TAG}' already exists." >&2
  exit 1
fi

echo "Board:           ${BOARD}"
echo "Current version: ${CURRENT_VER} (latest tag: ${LATEST_TAG:-none})"
echo "Target version:  ${NEW_VER}"
echo "Target tag:      ${NEW_TAG}"

if [ "$DRY_RUN" -eq 1 ]; then
  echo ""
  echo "[dry-run] Would run:"
  echo "  task verify BOARD=${BOARD}"
  echo "  Update ${BOARD_JSON} version: ${CURRENT_VER} -> ${NEW_VER}"
  echo "  bunx biome check ${BOARD_JSON}"
  if [ "$CURRENT_VER" != "$NEW_VER" ]; then
    echo "  git add ${BOARD_JSON}"
    echo "  git commit -m \"chore(release): bump ${BOARD} to v${NEW_VER}\""
  fi
  echo "  git tag -a \"${NEW_TAG}\" -m \"Release ${BOARD} v${NEW_VER}\""
  echo "  git push --atomic origin main \"${NEW_TAG}\""
  exit 0
fi

echo "Running pre-release verification for ${BOARD}..."
task verify BOARD="$BOARD"

echo "Updating ${BOARD_JSON} to ${NEW_VER}..."
bun -e '
import { readFileSync, writeFileSync } from "node:fs";
const [file, ver] = process.argv.slice(1);
const data = JSON.parse(readFileSync(file, "utf8"));
data.version = ver;
writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
' "$BOARD_JSON" "$NEW_VER"

bunx biome check "$BOARD_JSON"

if [ -n "$(git status --porcelain "$BOARD_JSON")" ]; then
  git add "$BOARD_JSON"
  git commit -m "chore(release): bump ${BOARD} to v${NEW_VER}"
fi

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "Error: Working directory not clean after release bump." >&2
  exit 1
fi

echo "Tagging release ${NEW_TAG}..."
git tag -a "$NEW_TAG" -m "Release ${BOARD} v${NEW_VER}"

echo "Pushing atomically to origin..."
git push --atomic origin main "$NEW_TAG"

echo "Release ${NEW_TAG} pushed successfully!"
