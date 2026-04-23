const test = require('node:test');
const assert = require('node:assert/strict');

const { OpenFluidClient } = require('@openfluid/sdk');

const indexerUrl = process.env.OPENFLUID_E2E_INDEXER_URL;
const participantUrl = process.env.OPENFLUID_E2E_PARTICIPANT_URL;
const token = process.env.OPENFLUID_E2E_LEDGER_TOKEN;
const party = process.env.OPENFLUID_E2E_PARTY;
const asset = process.env.OPENFLUID_E2E_ASSET ?? 'USD';

const shouldRun = Boolean(indexerUrl && participantUrl && token && party);

test(shouldRun ? 'SDK and indexer agree on a live Canton balance snapshot' : 'skipped live Canton integration test', { skip: !shouldRun }, async () => {
  const client = new OpenFluidClient({
    participantUrl,
    party,
    token,
    userId: process.env.OPENFLUID_E2E_USER_ID || 'openfluid-operator-user',
  });

  const sdkBalance = await client.balance.get(party, asset);
  const response = await fetch(`${indexerUrl}/balance/${encodeURIComponent(party)}/${encodeURIComponent(asset)}`);
  assert.equal(response.ok, true);

  const indexerBalance = await response.json();
  assert.equal(indexerBalance.settled, sdkBalance.settled);
  assert.equal(indexerBalance.realtime, sdkBalance.realtime);
  assert.equal(indexerBalance.lastSettled, sdkBalance.lastSettled);

  const health = await fetch(`${indexerUrl}/health`);
  assert.equal(health.ok, true);
});
