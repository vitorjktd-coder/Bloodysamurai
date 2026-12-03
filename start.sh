#!/usr/bin/env bash
# Build the static IRON VEIL site into PROJECT_DIR/dist and serve it in the
# foreground. The controller launches this script inside its tmux app-server.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="${PROJECT_DIR:-$SCRIPT_DIR}"
cd "$PROJECT_DIR"
PROJECT_DIR="$(pwd -P)"

PORT="${PORT:-3000}"
OPENCODE_WEB_DIR="${OPENCODE_WEB_DIR:-${RUNNER_TEMP:-/tmp}/omgithub-web}"

timed() {
  local label="$1"
  shift
  echo "[start] $(date -u +%FT%TZ) :: $label"
  /usr/bin/time -p "$@"
}

echo "[start] project=$PROJECT_DIR port=$PORT"
timed "ensure worker metadata directory" mkdir -p "$OPENCODE_WEB_DIR"
OPENCODE_WEB_DIR="$(cd "$OPENCODE_WEB_DIR" && pwd -P)"
DEPLOYMENT_OUTPUT="$OPENCODE_WEB_DIR/deployment-output.json"
BUILD_DIR="$PROJECT_DIR/dist"

if [ -f "$PROJECT_DIR/package.json" ]; then
  if [ -f "$PROJECT_DIR/package-lock.json" ]; then
    timed "install dependencies" npm ci --no-audit --no-fund --ignore-scripts
  else
    timed "install dependencies" npm install --no-audit --no-fund --ignore-scripts
  fi
fi

timed "clean previous build" rm -rf "$BUILD_DIR"
timed "create build directory" mkdir -p "$BUILD_DIR"

# Copy every publishable root entry. Runtime/source-control/worker files are
# deliberately excluded; the built output contains only the static site.
shopt -s nullglob
for entry in "$PROJECT_DIR"/*; do
  base="${entry##*/}"
  case "$base" in
    dist|node_modules|scripts|screenshots|*.sh|package.json|package-lock.json|README.md|Agents.md|*.log|*.pid) continue ;;
  esac
  timed "copy $base" cp -R "$entry" "$BUILD_DIR/"
done
shopt -u nullglob

if [ ! -f "$BUILD_DIR/index.html" ]; then
  echo "[start] build failed: $BUILD_DIR/index.html is missing" >&2
  exit 1
fi

timed "write deployment output" node -e '
  const fs = require("node:fs");
  const [output, project, directory] = process.argv.slice(1);
  fs.writeFileSync(output, JSON.stringify({ project, directory }));
' "$DEPLOYMENT_OUTPUT" "$PROJECT_DIR" "$BUILD_DIR"

timed "verify deployment output" node -e '
  const fs = require("node:fs");
  const value = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  if (value.project !== process.argv[2] || value.directory !== process.argv[3]) {
    throw new Error("deployment-output.json does not describe this build");
  }
  if (!fs.statSync(value.directory).isDirectory()) {
    throw new Error("deployment directory does not exist");
  }
' "$DEPLOYMENT_OUTPUT" "$PROJECT_DIR" "$BUILD_DIR"

echo "[start] $(date -u +%FT%TZ) :: serving $BUILD_DIR on 0.0.0.0:$PORT"
exec node "$PROJECT_DIR/scripts/static-server.mjs" "$BUILD_DIR" "$PORT"
