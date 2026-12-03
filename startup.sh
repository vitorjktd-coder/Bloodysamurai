#!/usr/bin/env bash
# Once-per-worker prerequisites. Keep this file limited to setup that is safe
# to run before the project starts; start.sh owns the build and server.
set -euo pipefail

timed() {
  local label="$1"
  shift
  echo "[startup] $(date -u +%FT%TZ) :: $label"
  /usr/bin/time -p "$@"
}

# capture.sh drives the runtime's Playwright installation. Installing the
# matching Chromium build is idempotent and fast when it is already present.
timed "ensure Playwright Chromium" playwright-cli install-browser chromium
