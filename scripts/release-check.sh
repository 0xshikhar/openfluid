#!/bin/bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

cd "$ROOT_DIR"

export XDG_CACHE_HOME="${XDG_CACHE_HOME:-$ROOT_DIR/.cache}"
mkdir -p "$XDG_CACHE_HOME"

echo "Running workspace build..."
pnpm build

echo "Running workspace tests..."
pnpm test

echo "Running demo builds..."
pnpm build:apps

if [[ -n "${CANTON_JSON_API_URL:-}" || -n "${CANTON_URL:-}" ]]; then
  echo "Running Canton smoke test..."
  bash "$ROOT_DIR/scripts/test-canton.sh"
else
  echo "Skipping Canton smoke test; set CANTON_JSON_API_URL or CANTON_URL to enable it."
fi

echo "Release check complete."
