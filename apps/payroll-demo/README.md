# OpenFluid Payroll Demo

This app is a live-backed payroll showcase for the OpenFluid `DistributionPool` contract.
It has two modes:

- `Live Canton mode` when the demo stack is running and the required Canton env vars are present.
- `Local demo mode` when the live stack is missing, in which case the UI falls back to seeded mock data.

The UI always asks for `Admin Token CID` and `Member Token CID` in live workflows.
Those are not tax IDs or payroll employee numbers. They are Canton contract IDs for `StreamToken` contracts.

## Quick Start

From the repository root:

```bash
pnpm demo:payroll
```

That command:

1. starts Canton on the local JSON API
2. starts the OpenFluid indexer
3. seeds a payroll pool, operator party, receiver party, and token contracts
4. launches the payroll app on `http://127.0.0.1:3001`

If you only want the UI and already have live Canton env vars configured:

```bash
pnpm dev:payroll
```

## What The Demo Uses

The live payroll route reads these env vars:

- `OPENFLUID_PARTICIPANT_URL`
- `OPENFLUID_LEDGER_ID`
- `OPENFLUID_LEDGER_TOKEN`
- `OPENFLUID_PARTY`
- `OPENFLUID_OPERATOR_PARTY`
- `OPENFLUID_POOL_ID`
- `OPENFLUID_POOL_ASSET`
- `OPENFLUID_INDEXER_URL`

If any of the required live vars are missing, the app falls back to the mock payroll surface.

## The Important IDs

The payroll demo uses three different kinds of IDs:

- `Party` IDs, such as `Alice::...` or `OpenFluidOperator::...`
- `Pool` IDs, such as `payroll-pool-001`
- Token contract IDs, which are the values you paste into `Admin Token CID` and `Member Token CID`

You usually need both a party and a token CID to test a live add-member flow.

For the seeded local demo:

- `Admin Token CID` is `operatorToken` from `log/seed-canton.log`
- `Member Token CID` is `receiverToken` from `log/seed-canton.log`
- `Pool ID` is `poolId` from `log/seed-canton.log`
- `Current party` is `receiverParty` unless you override `OPENFLUID_PARTY`

## Where To Get The IDs

The easiest source is the seed output:

```bash
cat log/seed-canton.log
```

When the local seed is successful, it prints JSON like:

- `seeded`
- `operatorParty`
- `receiverParty`
- `operatorToken` for the admin token CID
- `receiverToken` for the seeded member token CID
- `streamId`
- `poolId`
- `membershipId`

For the current local run, `log/seed-canton.log` already contains those values.
If you reseed Canton, the party and contract IDs can change.

The live app log is also useful:

```bash
cat log/payroll-demo.log
```

That log shows whether the app started in mock mode or live mode.

## How To Test The Demo Properly

### 1. Confirm live mode

Open `http://127.0.0.1:3001` and check the top-right badge:

- `Live Canton mode` means the demo can read/write live Canton data.
- `Local demo mode` means it fell back to seeded in-memory data.

If it is in mock mode, start the full stack with `pnpm demo:payroll`.

### 2. Confirm the current party

The employee side of the app shows the current live party.
That value comes from `OPENFLUID_PARTY`.

If the current party is not a member of the pool, the app will say:

```text
Current party ... is not a member of this pool.
```

That usually means you are using the wrong party ID or the member has not been added yet.

### 3. Confirm the pool exists

Use the indexer:

```bash
curl -fsS http://127.0.0.1:3000/pools/payroll-pool-001
curl -fsS http://127.0.0.1:3000/pools/payroll-pool-001/members
```

These routes show the live payroll pool and the seeded memberships.
The membership response includes the `tokenCid` for each member, which is the CID you need for the member form.

### 4. Add a member

In the employer view:

- `Member Party` must be a valid Canton party ID
- `Units` controls the member's share of the pool
- `Member Token CID` must be the member's `StreamToken` contract ID

For the seeded demo, the member token CID is `receiverToken` in `log/seed-canton.log`.
For a new party, you must mint or wrap a token contract for that party first, then use the returned contract ID.

### 5. Claim

Switch to the employee view and click `Claim accrued payroll`.
That only works for the current party configured in `OPENFLUID_PARTY`.

## How To Create A New User For The Demo

In this project, a "new user" means:

1. a new Canton party
2. a token contract owned by that party
3. optionally, a new pool membership that points at that token CID

There is no automatic user registry in the payroll app.
You create the party on Canton, mint or wrap the token, then add the member.

### Fast path

Use the seed script and reuse the values it prints:

```bash
pnpm test:canton
```

That command resolves or allocates the local parties, seeds the demo contracts, and prints the live IDs.

### Manual path

If you want a fresh party for testing, allocate one on Canton and then mint a token for it.
The payroll UI does not allocate parties for you.

After you have the new token contract, use its contract ID in `Member Token CID`.

## What The Logs Should Show

### Startup

Good startup output looks like:

- `Next.js 14.x` starting on `http://127.0.0.1:3001`
- `OpenFluid API running on port 3000`
- `seeded: true` in `log/seed-canton.log`

### Live state load

When the payroll app connects successfully, `log/payroll-demo.log` should show structured JSON with:

- `message: live payroll state loaded`
- `poolId`
- `poolStatus`
- `memberCount`
- `currentParty`

If the live config is missing, the server logs:

- `payroll demo not configured for live Canton`

If Canton is reachable but no payroll pool is available yet, the server logs:

- `No live payroll pool found, showing local demo data.`

### Action handling

When you use the UI, the API route logs:

- `api request received`
- `payroll action requested`
- `api request failed` if a live Canton call fails

Those are the first lines to check when an add-member, create, claim, or close action does not work.

## Troubleshooting

### The app is in mock mode

- Run `pnpm demo:payroll`
- Confirm Canton is on `http://127.0.0.1:7575`
- Confirm the indexer is on `http://127.0.0.1:3000`
- Confirm `OPENFLUID_PARTY` and `OPENFLUID_OPERATOR_PARTY` are set

### Add member fails

- Verify `Member Party` is a real Canton party ID
- Verify `Member Token CID` is the member's token contract ID
- Verify the pool ID exists
- Check `log/payroll-demo.log` for `api request failed`

### Live party is not visible in the pool

- Check `curl -fsS http://127.0.0.1:3000/pools/payroll-pool-001/members`
- Confirm the current party matches the seeded receiver party
- Re-run `pnpm test:canton` if you want the seed script to rebuild the live demo state

### The demo never leaves local mode

- Check `log/seed-canton.log` for a successful seed
- Check `log/indexer.log` for `OpenFluid API running on port 3000`
- Check `log/payroll-demo.log` for the startup line from Next.js

## Related Files

- [apps/payroll-demo/src/app/page.tsx](./src/app/page.tsx)
- [apps/payroll-demo/src/app/api/payroll-demo/route.ts](./src/app/api/payroll-demo/route.ts)
- [apps/payroll-demo/src/lib/payroll-server.ts](./src/lib/payroll-server.ts)
- [apps/payroll-demo/src/lib/payroll-data.ts](./src/lib/payroll-data.ts)
- [scripts/demo-stack.sh](../../scripts/demo-stack.sh)
- [scripts/seed-canton.cjs](../../scripts/seed-canton.cjs)
