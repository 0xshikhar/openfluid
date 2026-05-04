# OpenFluid Subscription Demo

This is the hands-on subscription showcase for OpenFluid. It demonstrates `StreamAgreement`-backed SaaS billing on Canton with:

- a live Next.js frontend
- a server-side API route backed by the OpenFluid SDK
- a seeded Canton participant and indexer
- live actions for create, pause, resume, top up, and cancel
- a mock fallback when Canton is not configured

## What You Get

When you run the demo stack, the subscription app starts with:

- a live Canton connection when the local stack is available
- a seeded subscriber party and provider party
- a seeded USDC subscription stream you can pause, resume, top up, and cancel
- a balance snapshot from the indexer when it is available

The seed is intentionally hands-on. You can open the app and immediately try the controls without manual Canton setup.

## Quick Start

From the repository root:

```bash
pnpm demo:subscription
```

That command will:

1. build contracts if needed
2. start Canton on the local JSON API
3. start the OpenFluid indexer
4. seed the ledger with the payroll and subscription demo data
5. launch the Subscription demo on `http://127.0.0.1:3002`

If you only want the frontend after the stack is already running:

```bash
pnpm dev:subscription
```

If you started `pnpm demo:payroll`, the subscription app will not be running on port `3002`. Use `pnpm demo`, `pnpm demo:all`, or `pnpm demo:subscription` when you want the subscription route available.

## URLs

- Frontend: `http://127.0.0.1:3002`
- Live API route: `http://127.0.0.1:3002/api/subscription-demo`
- Indexer: `http://127.0.0.1:3000`
- Canton JSON API: `http://127.0.0.1:7575`

## What To Try In The UI

1. Open the subscription app and confirm the top-right badge says `Live Canton mode`.
2. Check the seeded subscription in the subscriber tab.
3. Click `Pause`, then `Resume`.
4. Click `Top Up` to add deposit headroom.
5. Click `Cancel` to archive the stream.
6. Switch to the provider tab and confirm the list updates.
7. Click `New Subscription` and create a new stream with a unique service name.

The live stack is pre-wired to the seeded subscriber and provider parties. The `Service Name` you enter becomes the live stream label used by the demo. Keep it unique if you want to create multiple subscriptions.
The `Subscriber` field is a demo label only. The actual live subscriber party is the seeded Canton party shown by the banner in the app.
The server console now prints structured request, ledger, and transaction summaries for each action so you can trace what Canton actually processed.

## How The Live Flow Works

Frontend:

- `src/app/page.tsx` renders the subscription dashboard
- it fetches `/api/subscription-demo` for live or mock state
- it posts actions back to the same route for live mutations

Backend:

- `src/app/api/subscription-demo/route.ts` exposes the live API
- `src/lib/subscription-server.ts` loads state and executes live actions
- the server talks to the OpenFluid SDK only on the server side

Chain and indexer:

- the SDK queries Canton through the JSON API
- the demo seed script creates the StreamToken and StreamAgreement contracts needed for the live experience
- the indexer provides the balance snapshot shown in the UI when available

## Verification

Use these commands after starting the demo stack:

```bash
curl -fsS http://127.0.0.1:7575/v2/state/ledger-end
curl -fsS http://127.0.0.1:3000/health
curl -fsS http://127.0.0.1:3002/api/subscription-demo
pnpm test:subscription
```

Expected behavior:

- Canton responds with a ledger offset
- the indexer responds with `ok` on `/health`
- the subscription API returns `live: true`
- the smoke test creates, pauses, resumes, tops up, and cancels a temporary subscription successfully

## Environment Variables

The demo stack will usually set these for you:

- `OPENFLUID_PARTICIPANT_URL`
- `OPENFLUID_LEDGER_ID`
- `OPENFLUID_LEDGER_TOKEN`
- `OPENFLUID_PARTY`
- `OPENFLUID_OPERATOR_PARTY`
- `OPENFLUID_INDEXER_URL`
- `OPENFLUID_SUBSCRIPTION_ASSET` defaults to `USDC`
- `OPENFLUID_SUBSCRIPTION_STREAM_ID` defaults to `subscription-demo-pro-api`

If you run the frontend manually, make sure the live Canton variables are present or the app will fall back to mock mode.

## Troubleshooting

If the app shows mock mode:

- start it with `pnpm demo:subscription`
- or start the full stack with `pnpm demo`
- confirm Canton is on `127.0.0.1:7575`
- confirm the indexer is on `127.0.0.1:3000`
- confirm the subscription asset matches the seeded asset

If `http://127.0.0.1:3002` does not respond at all:

- confirm you did not start the stack in `payroll` mode only
- rerun `pnpm demo:subscription` or `pnpm demo`
- check `log/subscription-demo.log` for Next.js startup errors

If live creation fails:

- use a unique service name
- rerun `pnpm demo:subscription` so the seed can rebuild the live subscription state
- check `log/seed-canton.log` and `log/subscription-demo.log`

If the balance snapshot is missing:

- the app still works
- the indexer may be unavailable or not yet ready
- check `log/indexer.log`

## Related Files

- [apps/subscription-demo/src/app/page.tsx](./src/app/page.tsx)
- [apps/subscription-demo/src/app/api/subscription-demo/route.ts](./src/app/api/subscription-demo/route.ts)
- [apps/subscription-demo/src/lib/subscription-server.ts](./src/lib/subscription-server.ts)
- [scripts/demo-stack.sh](../../scripts/demo-stack.sh)
- [scripts/test-subscription-demo.sh](../../scripts/test-subscription-demo.sh)
