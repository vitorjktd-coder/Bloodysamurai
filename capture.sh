#!/usr/bin/env bash
# Capture the deployed site in desktop and mobile Chromium views.
# Exits 0 on success, 75 for temporary browser/navigation infrastructure
# failures, and 1 for script or rendering defects.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="${PROJECT_DIR:-$SCRIPT_DIR}"
PROJECT_DIR="$(cd "$PROJECT_DIR" && pwd -P)"

timed() {
  local label="$1"
  shift
  echo "[capture] $(date -u +%FT%TZ) :: $label"
  /usr/bin/time -p "$@"
}

if [ -z "${CAPTURE_URL:-}" ]; then
  echo "[capture] CAPTURE_URL is required" >&2
  exit 1
fi
if [ -z "${CAPTURE_DIR:-}" ]; then
  echo "[capture] CAPTURE_DIR is required" >&2
  exit 1
fi

timed "create capture directory" mkdir -p "$CAPTURE_DIR"

CAPTURE_DIR_REAL="$(cd "$CAPTURE_DIR" && pwd -P)"
PROJECT_DIR_REAL="$(cd "$PROJECT_DIR" && pwd -P)"
if [ "$CAPTURE_DIR_REAL" = "$PROJECT_DIR_REAL" ] || [[ "$CAPTURE_DIR_REAL" == "$PROJECT_DIR_REAL"/* ]]; then
  echo "[capture] CAPTURE_DIR must be outside the project source: $CAPTURE_DIR_REAL" >&2
  exit 1
fi

status=0
set +e
/usr/bin/time -p node "$SCRIPT_DIR/scripts/capture.mjs"
status=$?
set -e

echo "[capture] $(date -u +%FT%TZ) :: finished with exit $status"
exit "$status"
