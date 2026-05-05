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
export INDEXER_URL="${INDEXER_URL:-http://127.0.0.1:3000}"
export SUBSCRIPTION_URL="${SUBSCRIPTION_URL:-http://127.0.0.1:3002}"

echo "Checking Canton JSON API..."
curl -fsS "$CANTON_JSON_API_URL/v2/state/ledger-end" >/dev/null

echo "Checking indexer health..."
curl -fsS "$INDEXER_URL/health" >/dev/null

echo "Checking subscription frontend and live API..."
node <<'NODE'
const baseUrl = (process.env.SUBSCRIPTION_URL || 'http://127.0.0.1:3002').replace(/\/+$/, '');

function slugifyLabel(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function request(pathname, init = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    cache: 'no-store',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });

  return response;
}

async function readJson(pathname, init = {}) {
  const response = await request(pathname, init);
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload?.error || `Request failed (${response.status})`;
    throw new Error(message);
  }
  return payload;
}

async function main() {
  const page = await request('/');
  if (!page.ok) {
    throw new Error(`Subscription frontend returned ${page.status}`);
  }

  const initial = await readJson('/api/subscription-demo');
  if (!initial.live) {
    throw new Error('Subscription demo is not in live mode');
  }
  if (!Array.isArray(initial.subscriptions) || initial.subscriptions.length === 0) {
    throw new Error('Expected at least one live subscription');
  }
  if (!initial.subscriber || !initial.provider) {
    throw new Error('Live party labels are missing from the subscription demo state');
  }

  const label = `smoke subscription ${Date.now().toString(36)}`;
  const streamId = slugifyLabel(label);

  const created = await readJson('/api/subscription-demo', {
    method: 'POST',
    body: JSON.stringify({
      action: 'create',
      serviceName: label,
      subscriber: 'Smoke Tester',
      flowRate: '6',
      deposit: '60',
    }),
  });

  const createdSubscription = created.subscriptions.find((subscription) => subscription.streamId === streamId);
  if (!createdSubscription) {
    throw new Error('The created subscription was not returned by the live API');
  }
  if (createdSubscription.status !== 'active') {
    throw new Error(`New subscription is not active: ${createdSubscription.status}`);
  }

  const paused = await readJson('/api/subscription-demo', {
    method: 'POST',
    body: JSON.stringify({ action: 'pause', streamId }),
  });
  const pausedSubscription = paused.subscriptions.find((subscription) => subscription.streamId === streamId);
  if (!pausedSubscription || pausedSubscription.status !== 'paused') {
    throw new Error('Pause did not update the subscription status');
  }

  const resumed = await readJson('/api/subscription-demo', {
    method: 'POST',
    body: JSON.stringify({ action: 'resume', streamId }),
  });
  const resumedSubscription = resumed.subscriptions.find((subscription) => subscription.streamId === streamId);
  if (!resumedSubscription || resumedSubscription.status !== 'active') {
    throw new Error('Resume did not reactivate the subscription');
  }

  const toppedUp = await readJson('/api/subscription-demo', {
    method: 'POST',
    body: JSON.stringify({ action: 'topUp', streamId, amount: '10' }),
  });
  const toppedUpSubscription = toppedUp.subscriptions.find((subscription) => subscription.streamId === streamId);
  if (!toppedUpSubscription || toppedUpSubscription.deposit <= resumedSubscription.deposit) {
    throw new Error('Top-up did not increase the deposit');
  }

  const cancelled = await readJson('/api/subscription-demo', {
    method: 'POST',
    body: JSON.stringify({ action: 'cancel', streamId }),
  });
  const cancelledSubscription = cancelled.subscriptions.find((subscription) => subscription.streamId === streamId);
  if (!cancelledSubscription || cancelledSubscription.status !== 'cancelled') {
    throw new Error('Cancel did not mark the subscription as cancelled');
  }

  console.log(JSON.stringify({
    frontend: 'ok',
    live: true,
    initialSubscriptions: initial.subscriptions.length,
    smokeStreamId: streamId,
    remainingSubscriptions: cancelled.subscriptions.length,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
NODE

echo "Subscription smoke test passed."
