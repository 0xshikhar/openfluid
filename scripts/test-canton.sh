#!/bin/bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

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

export CANTON_JSON_API_URL="${CANTON_JSON_API_URL:-http://127.0.0.1:7575}"
export CANTON_LEDGER_TOKEN="${CANTON_LEDGER_TOKEN:-not-safe-for-production}"
export OPENFLUID_OPERATOR_PARTY="${OPENFLUID_OPERATOR_PARTY:-OpenFluidOperator}"
export INDEXER_URL="${INDEXER_URL:-http://127.0.0.1:3000}"

resolve_party() {
  local party_hint="$1"
  node - "$party_hint" <<'NODE'
const hint = process.argv[2];
const baseUrl = (process.env.CANTON_JSON_API_URL || process.env.CANTON_URL || 'http://127.0.0.1:7575').replace(/\/+$/, '');
const token = process.env.CANTON_LEDGER_TOKEN || process.env.CANTON_TOKEN || 'not-safe-for-production';

async function json(pathname) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
    },
  });
  if (!response.ok) {
    throw new Error(`Canton request failed (${response.status}): ${await response.text()}`);
  }
  return response.json();
}

(async () => {
  const participant = await json('/v2/parties/participant-id');
  const namespace = participant.participantId.split('::')[1] || participant.participantId;
  const partyIdentifier = `${hint}::${namespace}`;
  try {
    const response = await json(`/v2/parties/party?parties=${partyIdentifier}`);
    const party = response?.partyDetails?.[0]?.party;
    if (party) {
      process.stdout.write(party);
      return;
    }
  } catch {
    // Allocate below if the lookup fails.
  }

  const allocated = await fetch(`${baseUrl}/v2/parties`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      partyIdHint: hint,
      identityProviderId: '',
    }),
  });

  if (!allocated.ok) {
    throw new Error(`Unable to resolve or allocate party for hint ${hint}: ${allocated.status} ${await allocated.text()}`);
  }

  const response = await allocated.json();
  const party = response?.partyDetails?.party;
  if (!party) {
    throw new Error(`Unable to resolve party for hint ${hint}`);
  }
  process.stdout.write(party);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
NODE
}

RECEIVER_PARTY="$(resolve_party "${OPENFLUID_RECEIVER_PARTY_HINT:-Alice}")"
OPERATOR_PARTY="$(resolve_party "${OPENFLUID_OPERATOR_PARTY_HINT:-OpenFluidOperator}")"
export OPENFLUID_RECEIVER_PARTY="$RECEIVER_PARTY"
export OPENFLUID_OPERATOR_PARTY="$OPERATOR_PARTY"

echo "Seeding Canton..."
node "$ROOT_DIR/scripts/seed-canton.cjs"

echo "Checking indexer health..."
curl -fsS "$INDEXER_URL/health" >/dev/null
curl -fsS "$INDEXER_URL/ready" >/dev/null

echo "Checking OpenFluid read paths..."
curl -fsS "$INDEXER_URL/streams?party=$RECEIVER_PARTY" >/dev/null
curl -fsS "$INDEXER_URL/streams/seed-stream-001" >/dev/null
curl -fsS "$INDEXER_URL/tokens/$RECEIVER_PARTY" >/dev/null
curl -fsS "$INDEXER_URL/pools/payroll-pool-001" >/dev/null
curl -fsS "$INDEXER_URL/pools/payroll-pool-001/members" >/dev/null
curl -fsS "$INDEXER_URL/balance/$RECEIVER_PARTY/USD" >/dev/null

echo "Checking SDK query path..."
node <<'NODE'
const path = require('node:path');
const { OpenFluidClient } = require(path.resolve(process.cwd(), 'sdk'));

(async () => {
  const client = new OpenFluidClient({
    participantUrl: process.env.CANTON_JSON_API_URL,
    party: process.env.OPENFLUID_RECEIVER_PARTY,
    userId: process.env.OPENFLUID_RECEIVER_USER_ID || 'alice-user',
    token: process.env.CANTON_LEDGER_TOKEN,
    operatorParty: process.env.OPENFLUID_OPERATOR_PARTY || 'OpenFluidOperator',
  });

  const stream = await client.streams.get('seed-stream-001');
  const balance = await client.balance.get('Alice', 'USD');
  if (!stream) {
    throw new Error('SDK stream query returned no result');
  }
  if (!balance || typeof balance.settled !== 'string') {
    throw new Error('SDK balance query failed');
  }
  console.log(JSON.stringify({ streamId: stream.streamId, settled: balance.settled }));
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
NODE

echo "Canton smoke test passed."
