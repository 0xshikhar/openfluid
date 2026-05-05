#!/bin/bash
# Start the OpenFluid MVP stack on Canton 3.4.11 using the local JSON API example topology.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LOG_DIR="$ROOT_DIR/log"
LOG_FILE="${CANTON_LOG_FILE:-$LOG_DIR/canton-mvp.log}"
DAR_FILE="$ROOT_DIR/contracts/.daml/dist/openfluid-0.1.0.dar"
RENDERED_CONF="$LOG_DIR/canton-openfluid.rendered.conf"

resolve_canton_bin() {
  if [[ -n "${CANTON_BIN:-}" && -x "${CANTON_BIN:-}" ]]; then
    printf '%s\n' "$CANTON_BIN"
    return 0
  fi

  local bundled_bin="$ROOT_DIR/../canton-open-source-3.4.11/bin/canton"
  if [[ -x "$bundled_bin" ]]; then
    printf '%s\n' "$bundled_bin"
    return 0
  fi

  local system_bin
  system_bin="$(command -v canton 2>/dev/null || true)"
  if [[ -n "$system_bin" && -x "$system_bin" ]]; then
    printf '%s\n' "$system_bin"
    return 0
  fi

  return 1
}

load_env() {
  local file="$1"
  if [[ -f "$file" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "$file"
    set +a
  fi
}

load_env "$ROOT_DIR/.env.local"
load_env "$ROOT_DIR/.env"

mkdir -p "$LOG_DIR"

if [[ ! -f "$DAR_FILE" ]]; then
  echo "Missing OpenFluid DAR at $DAR_FILE. Run pnpm build:contracts first." >&2
  exit 1
fi

export CANTON_BIND_ADDRESS="${CANTON_BIND_ADDRESS:-0.0.0.0}"
export CANTON_JSON_API_URL="${CANTON_JSON_API_URL:-http://127.0.0.1:7575}"
export CANTON_PARTICIPANT_URL="${CANTON_PARTICIPANT_URL:-$CANTON_JSON_API_URL}"
export CANTON_URL="${CANTON_URL:-$CANTON_JSON_API_URL}"
export CANTON_ADMIN_API_URL="${CANTON_ADMIN_API_URL:-http://127.0.0.1:14012}"
export CANTON_LEDGER_TOKEN="${CANTON_LEDGER_TOKEN:-not-safe-for-production}"
export OPENFLUID_OPERATOR_PARTY="${OPENFLUID_OPERATOR_PARTY:-OpenFluidOperator}"

render_canton_config() {
  local template_file="$ROOT_DIR/scripts/canton-openfluid.conf"

  node - "$template_file" "$RENDERED_CONF" <<'NODE'
const fs = require('fs');

const templatePath = process.argv[2];
const outputPath = process.argv[3];
let contents = fs.readFileSync(templatePath, 'utf8');

const replacements = {
  __CANTON_SEQUENCER_PUBLIC_API_PORT__: process.env.CANTON_SEQUENCER_PUBLIC_API_PORT,
  __CANTON_SEQUENCER_ADMIN_API_PORT__: process.env.CANTON_SEQUENCER_ADMIN_API_PORT,
  __CANTON_MEDIATOR_ADMIN_API_PORT__: process.env.CANTON_MEDIATOR_ADMIN_API_PORT,
};

for (const [token, value] of Object.entries(replacements)) {
  if (!value) {
    throw new Error(`Missing replacement for ${token}`);
  }
  contents = contents.replaceAll(token, value);
}

fs.writeFileSync(outputPath, contents);
NODE
}

export CANTON_SEQUENCER_PUBLIC_API_PORT="${CANTON_SEQUENCER_PUBLIC_API_PORT:-5001}"
export CANTON_SEQUENCER_ADMIN_API_PORT="${CANTON_SEQUENCER_ADMIN_API_PORT:-5002}"
export CANTON_MEDIATOR_ADMIN_API_PORT="${CANTON_MEDIATOR_ADMIN_API_PORT:-5202}"

render_canton_config

CANTON_BIN_PATH="$(resolve_canton_bin || true)"
if [[ -z "$CANTON_BIN_PATH" ]]; then
  echo "Unable to find a Canton binary. Set CANTON_BIN or install canton-open-source-3.4.11 at ../canton-open-source-3.4.11." >&2
  exit 1
fi

echo "Starting Canton 3.4.11 JSON API daemon..."
echo "  JSON API:     $CANTON_JSON_API_URL"
echo "  Admin API:    $CANTON_ADMIN_API_URL"
echo "  Sequencer public API: $CANTON_SEQUENCER_PUBLIC_API_PORT"
echo "  Sequencer admin API:  $CANTON_SEQUENCER_ADMIN_API_PORT"
echo "  Mediator admin API:   $CANTON_MEDIATOR_ADMIN_API_PORT"
echo "  DAR:          $DAR_FILE"
echo "  Log file:     $LOG_FILE"

cd "$ROOT_DIR"

exec env PATH="/opt/homebrew/opt/openjdk/bin:$PATH" \
  "$CANTON_BIN_PATH" daemon \
  -c "$RENDERED_CONF" \
  --bootstrap scripts/canton-openfluid.canton \
  >"$LOG_FILE" 2>&1
