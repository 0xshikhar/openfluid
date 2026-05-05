#!/bin/bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LOG_DIR="$ROOT_DIR/log"
MODE="${1:-payroll}"
TAIL_PIDS=()

load_env() {
  local file="$1"
  if [[ -f "$file" ]]; then
    set -a
    # shellcheck disable=SC1090
    source "$file"
    set +a
  fi
}

usage() {
  cat <<'EOF'
Usage: scripts/demo-stack.sh [payroll|subscription|grants|all]

Starts the OpenFluid demo stack:
- Canton daemon
- OpenFluid indexer
- seeded contracts and parties
- one or more Next.js demo apps
EOF
}

if [[ "$MODE" == "-h" || "$MODE" == "--help" || "$MODE" == "help" ]]; then
  usage
  exit 0
fi

case "$MODE" in
  payroll|subscription|grants|all)
    ;;
  *)
    echo "Unknown demo mode: $MODE" >&2
    usage >&2
    exit 1
    ;;
esac

load_env "$ROOT_DIR/.env.local"
load_env "$ROOT_DIR/.env"

mkdir -p "$LOG_DIR" "$ROOT_DIR/.cache"

export XDG_CACHE_HOME="${XDG_CACHE_HOME:-$ROOT_DIR/.cache}"
export CANTON_BIND_ADDRESS="${CANTON_BIND_ADDRESS:-0.0.0.0}"
export CANTON_JSON_API_URL="${CANTON_JSON_API_URL:-http://127.0.0.1:7575}"
export CANTON_PARTICIPANT_URL="${CANTON_PARTICIPANT_URL:-$CANTON_JSON_API_URL}"
export CANTON_URL="${CANTON_URL:-$CANTON_JSON_API_URL}"
export CANTON_LEDGER_TOKEN="${CANTON_LEDGER_TOKEN:-not-safe-for-production}"
export OPENFLUID_LEDGER_ID="${OPENFLUID_LEDGER_ID:-canton}"
export OPENFLUID_PARTICIPANT_URL="${OPENFLUID_PARTICIPANT_URL:-$CANTON_JSON_API_URL}"
export OPENFLUID_LEDGER_TOKEN="${OPENFLUID_LEDGER_TOKEN:-$CANTON_LEDGER_TOKEN}"
export INDEXER_HOST="${INDEXER_HOST:-127.0.0.1}"
export INDEXER_PORT="${INDEXER_PORT:-3000}"
export INDEXER_URL="${INDEXER_URL:-http://$INDEXER_HOST:$INDEXER_PORT}"
export OPENFLUID_INDEXER_URL="${OPENFLUID_INDEXER_URL:-$INDEXER_URL}"
export OPENFLUID_POOL_ASSET="${OPENFLUID_POOL_ASSET:-${OPENFLUID_SEED_ASSET:-USD}}"

json_field() {
  local field="$1"
  node -e 'const field = process.argv[1]; let input = ""; process.stdin.setEncoding("utf8"); process.stdin.on("data", (chunk) => { input += chunk; }); process.stdin.on("end", () => { const value = JSON.parse(input)?.[field]; if (value !== undefined && value !== null) process.stdout.write(String(value)); });' "$field"
}

wait_for_http() {
  local label="$1"
  local url="$2"
  local pid="$3"
  local attempts="${4:-60}"
  local token="${5:-}"
  local attempt

  for ((attempt = 1; attempt <= attempts; attempt += 1)); do
    if [[ -n "$token" ]]; then
      if curl -fsS -H "Authorization: Bearer $token" "$url" >/dev/null 2>&1; then
        return 0
      fi
    elif curl -fsS "$url" >/dev/null 2>&1; then
      return 0
    fi

    if ! kill -0 "$pid" 2>/dev/null; then
      echo "$label exited before it became ready. Check the logs under $LOG_DIR." >&2
      return 1
    fi

    sleep 1
  done

  echo "Timed out waiting for $label at $url" >&2
  return 1
}

listener_cwd() {
  local pid="$1"
  lsof -nP -a -p "$pid" -d cwd -Fn 2>/dev/null | awk '/^n/ { print substr($0, 2); exit }'
}

kill_process_group() {
  local pid="$1"

  if ! kill -0 "$pid" 2>/dev/null; then
    return 0
  fi

  kill -- "-$pid" 2>/dev/null || kill "$pid" 2>/dev/null || true

  local attempt
  for attempt in 1 2 3 4 5 6 7 8 9 10; do
    if ! kill -0 "$pid" 2>/dev/null; then
      return 0
    fi
    sleep 0.5
  done

  kill -9 -- "-$pid" 2>/dev/null || kill -9 "$pid" 2>/dev/null || true
}

stop_stale_listener() {
  local label="$1"
  local port="$2"
  local expected_cwd="$3"
  local pids
  pids="$(lsof -t -iTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"

  [[ -z "$pids" ]] && return 0

  local pid cwd
  for pid in $pids; do
    cwd="$(listener_cwd "$pid")"
    if [[ -n "$cwd" && "$cwd" == "$expected_cwd"* ]]; then
      echo "Stopping stale $label listener on port $port (pid $pid)..."
      kill_process_group "$pid"
      continue
    fi

    echo "$label port $port is already in use by pid $pid${cwd:+ (cwd: $cwd)}." >&2
    echo "Stop that process or set a different PORT before retrying." >&2
    return 1
  done

  local attempt remaining
  for attempt in 1 2 3 4 5 6 7 8 9 10; do
    remaining="$(lsof -t -iTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
    [[ -z "$remaining" ]] && return 0
    sleep 0.5
  done

  remaining="$(lsof -t -iTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)"
  if [[ -n "$remaining" ]]; then
    echo "Port $port is still occupied after stopping $label. Remaining listeners: $remaining" >&2
    return 1
  fi
}

reclaim_stale_demo_ports() {
  stop_stale_listener "Canton sequencer public API" 5001 "$ROOT_DIR"
  stop_stale_listener "Canton sequencer admin API" 5002 "$ROOT_DIR"
  stop_stale_listener "Canton mediator admin API" 5202 "$ROOT_DIR"
  stop_stale_listener "Canton participant ledger API" 14011 "$ROOT_DIR"
  stop_stale_listener "Canton participant admin API" 14012 "$ROOT_DIR"
  stop_stale_listener "Canton JSON API" 7575 "$ROOT_DIR"
  stop_stale_listener "OpenFluid indexer" "$INDEXER_PORT" "$ROOT_DIR/indexer"
  stop_stale_listener "payroll-demo" 3001 "$ROOT_DIR/apps/payroll-demo"
  stop_stale_listener "subscription-demo" 3002 "$ROOT_DIR/apps/subscription-demo"
  stop_stale_listener "grants-demo" 3003 "$ROOT_DIR/apps/grants-demo"
}

wait_for_ports_to_clear() {
  local label="$1"
  shift
  local ports=("$@")
  local attempt port busy remaining

  for attempt in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30; do
    remaining=""
    busy=0
    for port in "${ports[@]}"; do
      if [[ -n "$(lsof -t -iTCP:"$port" -sTCP:LISTEN 2>/dev/null || true)" ]]; then
        busy=1
        remaining+="${remaining:+ }${port}"
      fi
    done

    if [[ "$busy" -eq 0 ]]; then
      return 0
    fi

    sleep 1
  done

  echo "Timed out waiting for $label ports to clear: ${ports[*]}" >&2
  return 1
}

start_background() {
  local label="$1"
  local logfile="$2"
  shift 2

  echo "Starting $label..."
  "$@" >"$logfile" 2>&1 &
  LAST_PID=$!
  echo "  log: $logfile"
}

follow_log() {
  local logfile="$1"

  tail -n 0 -F "$logfile" &
  TAIL_PIDS+=("$!")
}

if [[ ! -f "$ROOT_DIR/contracts/.daml/dist/openfluid-0.1.0.dar" ]]; then
  echo "Building contracts first..."
  pnpm --dir "$ROOT_DIR" run build:contracts
fi

if [[ "${CANTON_LOG_FILE:-}" == "" ]]; then
  export CANTON_LOG_FILE="$LOG_DIR/canton-mvp.log"
fi

cleanup() {
  local exit_code=$?
  if [[ -n "${INDEXER_PID:-}" ]]; then
    kill_process_group "$INDEXER_PID"
  fi
  if [[ -n "${PAYROLL_PID:-}" ]]; then
    kill_process_group "$PAYROLL_PID"
  fi
  if [[ -n "${SUBSCRIPTION_PID:-}" ]]; then
    kill_process_group "$SUBSCRIPTION_PID"
  fi
  if [[ -n "${GRANTS_PID:-}" ]]; then
    kill_process_group "$GRANTS_PID"
  fi
  if [[ -n "${CANTON_PID:-}" ]]; then
    kill_process_group "$CANTON_PID"
  fi
  for tail_pid in "${TAIL_PIDS[@]}"; do
    kill_process_group "$tail_pid"
  done
  wait 2>/dev/null || true
  exit "$exit_code"
}

trap cleanup EXIT INT TERM

reclaim_stale_demo_ports

max_canton_attempts=3
readonly CANTON_LISTENER_PORTS=(5001 5002 5202 14011 14012 7575)
CANTON_RETRY_DELAY_SECONDS="${CANTON_RETRY_DELAY_SECONDS:-60}"
for canton_attempt in $(seq 1 "$max_canton_attempts"); do
  echo "Starting Canton daemon... (attempt $canton_attempt/$max_canton_attempts)"
  bash "$ROOT_DIR/scripts/start-canton-mvp.sh" &
  CANTON_PID=$!

  if wait_for_http "Canton JSON API" "$CANTON_JSON_API_URL/v2/state/ledger-end" "$CANTON_PID" 90 "$CANTON_LEDGER_TOKEN"; then
    break
  fi

  kill_process_group "$CANTON_PID"
  wait "$CANTON_PID" 2>/dev/null || true
  wait_for_ports_to_clear "Canton" "${CANTON_LISTENER_PORTS[@]}"

  if [[ "$canton_attempt" == "$max_canton_attempts" ]]; then
    echo "Canton failed to start after $max_canton_attempts attempts. Check $CANTON_LOG_FILE." >&2
    exit 1
  fi

  echo "Retrying Canton startup in $CANTON_RETRY_DELAY_SECONDS seconds..."
  sleep "$CANTON_RETRY_DELAY_SECONDS"
done

follow_log "$CANTON_LOG_FILE"

echo "Seeding Canton data..."
SEED_OUTPUT="$(node "$ROOT_DIR/scripts/seed-canton.cjs" | tee "$LOG_DIR/seed-canton.log")"
OPENFLUID_OPERATOR_PARTY="$(printf '%s' "$SEED_OUTPUT" | json_field operatorParty)"
OPENFLUID_RECEIVER_PARTY="$(printf '%s' "$SEED_OUTPUT" | json_field receiverParty)"
OPENFLUID_SYNCHRONIZER_ID="$(printf '%s' "$SEED_OUTPUT" | json_field synchronizerId)"
OPENFLUID_POOL_ID="$(printf '%s' "$SEED_OUTPUT" | json_field poolId)"
OPENFLUID_SUBSCRIPTION_ASSET="$(printf '%s' "$SEED_OUTPUT" | json_field subscriptionAsset)"
OPENFLUID_SUBSCRIPTION_STREAM_ID="$(printf '%s' "$SEED_OUTPUT" | json_field subscriptionStreamId)"

export OPENFLUID_OPERATOR_PARTY="$OPENFLUID_OPERATOR_PARTY"
export OPENFLUID_PARTY="$OPENFLUID_RECEIVER_PARTY"
export OPENFLUID_RECEIVER_PARTY="$OPENFLUID_RECEIVER_PARTY"
export OPENFLUID_SYNCHRONIZER_ID="$OPENFLUID_SYNCHRONIZER_ID"
export OPENFLUID_POOL_ID="$OPENFLUID_POOL_ID"
export OPENFLUID_SUBSCRIPTION_ASSET="$OPENFLUID_SUBSCRIPTION_ASSET"
export OPENFLUID_SUBSCRIPTION_STREAM_ID="$OPENFLUID_SUBSCRIPTION_STREAM_ID"
export OPENFLUID_PARTICIPANT_URL="${OPENFLUID_PARTICIPANT_URL:-$CANTON_JSON_API_URL}"
export OPENFLUID_LEDGER_TOKEN="${OPENFLUID_LEDGER_TOKEN:-$CANTON_LEDGER_TOKEN}"
export OPENFLUID_INDEXER_URL="$INDEXER_URL"

echo "Starting OpenFluid indexer..."
start_background "indexer" "$LOG_DIR/indexer.log" pnpm --dir "$ROOT_DIR" run start:indexer
INDEXER_PID="$LAST_PID"
follow_log "$LOG_DIR/indexer.log"
wait_for_http "OpenFluid indexer" "$INDEXER_URL/health" "$INDEXER_PID" 90
wait_for_http "OpenFluid indexer readiness" "$INDEXER_URL/ready" "$INDEXER_PID" 90

start_payroll_demo() {
  start_background "payroll-demo" "$LOG_DIR/payroll-demo.log" pnpm --dir "$ROOT_DIR" run dev:payroll
  PAYROLL_PID="$LAST_PID"
  follow_log "$LOG_DIR/payroll-demo.log"
}

start_subscription_demo() {
  start_background "subscription-demo" "$LOG_DIR/subscription-demo.log" pnpm --dir "$ROOT_DIR" run dev:subscription
  SUBSCRIPTION_PID="$LAST_PID"
  follow_log "$LOG_DIR/subscription-demo.log"
}

start_grants_demo() {
  start_background "grants-demo" "$LOG_DIR/grants-demo.log" pnpm --dir "$ROOT_DIR" run dev:grants
  GRANTS_PID="$LAST_PID"
  follow_log "$LOG_DIR/grants-demo.log"
}

print_demo_endpoint() {
  local label="$1"
  local url="$2"
  local pid="${3:-}"

  if [[ -n "$pid" ]]; then
    echo "  $label: $url"
  else
    echo "  $label: not started in '$MODE' mode"
  fi
}

case "$MODE" in
  payroll)
    start_payroll_demo
    ;;
  subscription)
    start_subscription_demo
    ;;
  grants)
    start_grants_demo
    ;;
  all)
    start_payroll_demo
    start_subscription_demo
    start_grants_demo
    ;;
esac

echo
echo "OpenFluid demo stack is running."
echo "  Canton JSON API:  $CANTON_JSON_API_URL"
echo "  Indexer API:      $INDEXER_URL"
print_demo_endpoint "Payroll demo" "http://127.0.0.1:3001" "${PAYROLL_PID:-}"
print_demo_endpoint "Subscription demo" "http://127.0.0.1:3002" "${SUBSCRIPTION_PID:-}"
print_demo_endpoint "Grants demo" "http://127.0.0.1:3003" "${GRANTS_PID:-}"
echo "Logs:"
echo "  $LOG_DIR/canton-mvp.log"
echo "  $LOG_DIR/indexer.log"
echo "  $LOG_DIR/seed-canton.log"
if [[ -n "${PAYROLL_PID:-}" ]]; then
  echo "  $LOG_DIR/payroll-demo.log"
fi
if [[ -n "${SUBSCRIPTION_PID:-}" ]]; then
  echo "  $LOG_DIR/subscription-demo.log"
fi
if [[ -n "${GRANTS_PID:-}" ]]; then
  echo "  $LOG_DIR/grants-demo.log"
fi
echo
echo "Press Ctrl-C to stop the stack."

while true; do
  if ! kill -0 "$CANTON_PID" 2>/dev/null; then
    echo "Canton exited unexpectedly. Check $CANTON_LOG_FILE." >&2
    exit 1
  fi

  if ! kill -0 "$INDEXER_PID" 2>/dev/null; then
    echo "Indexer exited unexpectedly. Check $LOG_DIR/indexer.log." >&2
    exit 1
  fi

  if [[ -n "${PAYROLL_PID:-}" ]] && ! kill -0 "$PAYROLL_PID" 2>/dev/null; then
    echo "Payroll demo exited unexpectedly. Check $LOG_DIR/payroll-demo.log." >&2
    exit 1
  fi

  if [[ -n "${SUBSCRIPTION_PID:-}" ]] && ! kill -0 "$SUBSCRIPTION_PID" 2>/dev/null; then
    echo "Subscription demo exited unexpectedly. Check $LOG_DIR/subscription-demo.log." >&2
    exit 1
  fi

  if [[ -n "${GRANTS_PID:-}" ]] && ! kill -0 "$GRANTS_PID" 2>/dev/null; then
    echo "Grants demo exited unexpectedly. Check $LOG_DIR/grants-demo.log." >&2
    exit 1
  fi

  sleep 2
done
