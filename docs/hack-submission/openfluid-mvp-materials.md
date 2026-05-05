# OpenFluid - MVP Materials

## Summary

This document collects the artifacts that prove OpenFluid already has a working MVP: a reusable payment stream layer for Canton.

The strongest proof points are the payroll / payout demo and the subscription demo, both backed by the same contracts, SDK, indexer, and live demo stack.

Both demos are backed by the same underlying stack:

- Daml contracts
- TypeScript SDK
- indexer / API read layer
- live demo apps and smoke tests

Grants is a secondary expansion surface, not the core MVP identity.

## What Counts As MVP Evidence

For this submission, MVP evidence should show four things:

1. On-chain payment stream primitives
2. SDK and server integration
3. Read APIs and query surfaces
4. Human-visible product experiences

OpenFluid satisfies all four.

The judge-facing point is simple: the same primitive powers both payroll and subscription workflows.

## Core MVP Artifacts

### 1. Daml contracts

Relevant files include:

- `contracts/daml/OpenFluid/StreamToken.daml`
- `contracts/daml/OpenFluid/StreamAgreement.daml`
- `contracts/daml/OpenFluid/DistributionPool.daml`
- `contracts/daml/OpenFluid/StreamVault.daml`
- `contracts/daml/OpenFluid/ConditionalStream.daml`
- `contracts/daml/OpenFluid/Compliance.daml`
- `contracts/daml/OpenFluid/Triggers/*`

What these prove:

- the payment stream logic exists at the ledger layer
- lifecycle actions are contract-backed
- the same primitive can support more than one workflow

### 2. TypeScript SDK

Relevant files include:

- `sdk/src/client.ts`
- `sdk/src/token.ts`
- `sdk/src/stream.ts`
- `sdk/src/pool.ts`
- `sdk/src/balance.ts`
- `sdk/src/ledger/client.ts`

What these prove:

- app teams can integrate through a clean API
- product logic is not forced into raw ledger calls

### 3. Indexer and API layer

Relevant files include:

- `indexer/src/index.ts`
- `indexer/src/api/routes.ts`
- `indexer/src/services/query.ts`
- `indexer/src/services/balance.ts`
- `indexer/src/services/cache.ts`

What these prove:

- the UI and SDK can read live state through a dedicated service layer
- balances and stream status are exposed in a reusable way

### 4. Demo apps

Relevant files include:

- `apps/payroll-demo/`
- `apps/subscription-demo/`
- `apps/grants-demo/`

What these prove:

- the same primitive is visible in a real product experience
- payroll and subscription are the primary proof points
- grants is a follow-on expansion surface

## Live Demo Surfaces

### Payroll / payout demo

- Frontend: `http://127.0.0.1:3001`
- API route: `http://127.0.0.1:3001/api/payroll-demo`

Visible behaviors:

- pool summary
- member management
- live payout / claim flow
- state updates reflected through the UI

### Subscription demo

- Frontend: `http://127.0.0.1:3002`
- API route: `http://127.0.0.1:3002/api/subscription-demo`

Visible behaviors:

- live mode badge
- seeded subscription state
- create
- pause
- resume
- top up
- cancel

### Grants demo

- Frontend: `http://127.0.0.1:3003`

Visible behaviors:

- milestone and conditional release patterns
- server-backed read paths
- expansion-only proof, not core MVP

## Recommended Walkthrough Flow

Use the MVP in this order during review:

1. Show the repository structure and the demo scripts.
2. Start the stack with `pnpm demo`.
3. Open the payroll demo and show a live payout or claim flow.
4. Open the subscription demo and show create, pause, resume, top up, and cancel.
5. Show the indexer and SDK layer to prove this is reusable infrastructure, not a one-off app.
6. Mention grants only as secondary expansion.

The point of the walkthrough is to show the same primitive powering two different payment workflows.

## Suggested Screenshots To Include

Capture these and drop them into the final submission packet if possible:

- payroll dashboard showing live pool or member state
- subscription dashboard in live mode
- a terminal showing `pnpm demo` or the smoke test passing
- any log output that shows live Canton activity
- a small architecture diagram

## Suggested Video Assets

### Option A - One full walkthrough

Length:

- 3 to 5 minutes

Contents:

- product intro
- live payroll demo
- live subscription demo
- architecture explanation
- closing summary

### Option B - Two shorter clips

Clip 1:

- payroll flow

Clip 2:

- subscription flow

This is often easier to review than one long recording.

## Files Useful For Reviewers

- `README.md`
- `docs/hack-submission/00-submission-rationale.md`
- `docs/hack-submission/01-value-problem-statement.md`
- `docs/hack-submission/02-icp-audience-definition.md`
- `docs/hack-submission/03-metrics-validation-evidence.md`
- `docs/hack-submission/04-gtm-materials.md`
- `docs/hack-submission/openfluid-pitch.md`
- `docs/hack-submission/openfluid-pitch-deck.md`
- `status.md`
- `scripts/demo-stack.sh`
- `scripts/test-canton.sh`
- `scripts/test-subscription-demo.sh`
- `apps/subscription-demo/README.md`

## Minimum Submission Checklist

- [ ] One short demo video or walkthrough
- [ ] One product summary document
- [ ] One live demo URL or local demo route
- [ ] One visible proof artifact the judge can inspect in under 2 minutes
- [ ] One pitch deck or pitch video

## MVP Narrative

The MVP story should be:

> OpenFluid is a working Canton payment stream layer proven by live, contract-backed payroll and subscription flows.

That framing keeps the submission grounded in what the repository actually proves.
