# OpenFluid Testing Guide

This guide matches the current local setup on this machine:

- Canton 3.4.11
- Daml SDK 3.4.11
- dpm setup for v3.4.11
- OpenFluid indexer running in read-only mode
- seeded test data created through the SDK
- live reads verified through HTTP and SDK queries

Preferred end-to-end launch:

```bash
pnpm demo:payroll
```

If you are on a different Canton line, use the version-specific guide in `docs/mvp/` or `docs/production/`.

## What This Stack Tests

The local OpenFluid setup is verified in three layers:

1. Canton JSON API is reachable.
2. The OpenFluid indexer can query live Canton data.
3. The SDK can read the same contracts that the indexer returns.

The app is currently read-only from the indexer side. Writes happen through the SDK or Daml tooling, then the indexer reads the resulting contracts.

## Local Configuration

Current defaults from `.env.local`:

```bash
CANTON_JSON_API_URL=http://127.0.0.1:7575
CANTON_PARTICIPANT_URL=http://127.0.0.1:7575
CANTON_URL=http://127.0.0.1:7575
CANTON_ADMIN_API_URL=http://127.0.0.1:14012
CANTON_LEDGER_TOKEN=not-safe-for-production
OPENFLUID_PARTICIPANT_URL=http://127.0.0.1:7575
OPENFLUID_LEDGER_ID=canton
OPENFLUID_LEDGER_TOKEN=not-safe-for-production
OPENFLUID_PARTY=Alice::...
OPENFLUID_OPERATOR_PARTY=OpenFluidOperator::...
OPENFLUID_INDEXER_URL=http://127.0.0.1:3000
OPENFLUID_OPERATOR_USER_ID=openfluid-operator-user
OPENFLUID_RECEIVER_USER_ID=alice-user
OPENFLUID_OPERATOR_PARTY_HINT=OpenFluidOperator
OPENFLUID_RECEIVER_PARTY_HINT=Alice
INDEXER_URL=http://127.0.0.1:3000
```

Important:

- `7575` is the local Canton 3.4.11 JSON API endpoint used by this repo.
- Do not point the indexer at gRPC/admin ports such as `6865`, `10021`, or `10022`.
- The real party IDs are namespaced, for example `Alice::...` and `OpenFluidOperator::...`.

## Start The Stack

The demo launcher starts Canton and the indexer for you. If you want to debug the pieces manually, keep the old flow:

```bash
cd ~/Downloads/code/canton-network/openfluid
bash scripts/start-canton-mvp.sh
```

Then start the indexer in another terminal:

```bash
cd ~/Downloads/code/canton-network/openfluid
pnpm start:indexer
```

If you want to force the local env file into the shell first:

```bash
cd ~/Downloads/code/canton-network/openfluid
set -a
source .env.local
set +a
pnpm start:indexer
```

## Verify The Services

Check Canton:

```bash
curl -fsS http://127.0.0.1:7575/v2/state/ledger-end
```

Expected:

```json
{"offset":93}
```

The offset value will change over time.

Check the indexer:

```bash
curl -fsS http://127.0.0.1:3000/health
curl -fsS http://127.0.0.1:3000/ready
```

Expected:

```json
{"status":"ok","timestamp":"..."}
{"status":"ready"}
```

## Resolve Party IDs

For local Canton, the party names are usually namespace-qualified. Use the real party IDs when testing read routes.

```bash
curl -fsS 'http://127.0.0.1:7575/v2/parties/participant-id'
curl -fsS 'http://127.0.0.1:7575/v2/parties/party?parties=Alice::122040053f48fb2d2829273a9f650d9cfba7af5ccd753279c8d23b63f560682f375e'
curl -fsS 'http://127.0.0.1:7575/v2/parties/party?parties=OpenFluidOperator::122040053f48fb2d2829273a9f650d9cfba7af5ccd753279c8d23b63f560682f375e'
```

If you want to resolve them dynamically, use the smoke script. It already does this for you.

## Seed Data

Seed the local Canton ledger with one stream, one pool, and token contracts:

```bash
cd ~/Downloads/code/canton-network/openfluid
pnpm test:canton
```

That script:

1. resolves the real operator and receiver parties
2. creates or reuses the seed contracts
3. checks the indexer health routes
4. checks the read routes
5. checks the SDK query path

If the seed already exists, the script prints:

```json
{"seeded":false,"reason":"already-seeded",...}
```

That is fine.

For the subscription demo, run the dedicated smoke check after the demo stack is up:

```bash
cd ~/Downloads/code/canton-network/openfluid
pnpm test:subscription
```

That script checks the frontend, the live subscription API route, Canton readiness, the indexer readiness, and a full create/pause/resume/top-up/cancel lifecycle.
It uses the indexer health endpoint rather than `/ready`, because health is the stable probe for this local stack.

## Manual Read Checks

Use the resolved receiver party ID in the read paths. Example:

```bash
RECEIVER='Alice::122040053f48fb2d2829273a9f650d9cfba7af5ccd753279c8d23b63f560682f375e'
INDEXER='http://127.0.0.1:3000'

curl -fsS "$INDEXER/streams?party=$RECEIVER"
curl -fsS "$INDEXER/streams/seed-stream-001"
curl -fsS "$INDEXER/tokens/$RECEIVER"
curl -fsS "$INDEXER/pools/payroll-pool-001"
curl -fsS "$INDEXER/pools/payroll-pool-001/members"
curl -fsS "$INDEXER/balance/$RECEIVER/USD"
```

Expected behavior:

- `streams?party=...` returns the streams visible to that party
- `streams/seed-stream-001` returns the seeded stream
- `tokens/...` returns the visible token contracts
- `balance/.../USD` returns the settled and realtime balance snapshot

## SDK Check

The SDK should query the same live data that the indexer returns.

```ts
import { OpenFluidClient } from '@openfluid/sdk';

const client = new OpenFluidClient({
  participantUrl: 'http://127.0.0.1:7575',
  party: 'Alice::122040053f48fb2d2829273a9f650d9cfba7af5ccd753279c8d23b63f560682f375e',
  userId: 'alice-user',
  token: 'not-safe-for-production',
  operatorParty: 'OpenFluidOperator::122040053f48fb2d2829273a9f650d9cfba7af5ccd753279c8d23b63f560682f375e',
});

const stream = await client.streams.get('seed-stream-001');
const balance = await client.balance.get('Alice', 'USD');
```

The smoke script already runs the same check and prints a JSON summary.

## Test Commands

These are the commands we currently use locally:

```bash
cd ~/Downloads/code/canton-network/openfluid
pnpm build:contracts
pnpm test:sdk
pnpm test:indexer
pnpm test:canton
pnpm demo:payroll
```

Recommended order:

1. `pnpm build:contracts`
2. `pnpm test:sdk`
3. `pnpm test:indexer`
4. `pnpm test:canton`

## What Success Looks Like

When everything is working, you should see:

- Canton responds on `/v2/state/ledger-end`
- the indexer returns `ok` and `ready`
- `pnpm test:canton` ends with `Canton smoke test passed.`
- the SDK query returns `{"streamId":"seed-stream-001","settled":"..." }`
- the read routes return live JSON instead of `Indexer unavailable`

## Common Failures

| Error | Likely Cause | What To Check |
|-------|--------------|---------------|
| `ECONNREFUSED` | Canton is not running or wrong URL | Confirm `CANTON_JSON_API_URL=http://127.0.0.1:7575` |
| `fetch failed` | The indexer cannot reach Canton | Check the Canton process and JSON API endpoint |
| `Indexer unavailable` | Live query failed and the route returned 503 | Verify Canton, token, and party IDs |
| `404` on `/streams/stream-001` | Old test ID | Use `seed-stream-001` |
| `Missing non-optional field` | Seed/test script and SDK payloads are out of sync | Rebuild the SDK and rerun `pnpm test:canton` |

## Troubleshooting Order

1. Check Canton with `curl -fsS http://127.0.0.1:7575/v2/state/ledger-end`.
2. Check the indexer with `/health` and `/ready`.
3. Run `pnpm test:canton`.
4. If a read route fails, confirm the party ID is namespaced.
5. If the SDK query fails, rebuild the SDK with `pnpm test:sdk`.

## Related Files

- [scripts/test-canton.sh](../scripts/test-canton.sh)
- [scripts/start-canton-mvp.sh](../scripts/start-canton-mvp.sh)
- [docs/mvp/CANTON_2_MVP_INTEGRATION_GUIDE.md](./mvp/CANTON_2_MVP_INTEGRATION_GUIDE.md)
- [docs/production/CANTON_2_INTEGRATION_GUIDE.md](./production/CANTON_2_INTEGRATION_GUIDE.md)
