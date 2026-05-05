# OpenFluid - Metrics / Validation Evidence

## Summary

OpenFluid is validated by live, judge-visible proof: payroll/payout and subscription flows built on the same payment-stream primitive, supported by implemented contracts, a TypeScript SDK, indexer read routes, and repeatable smoke tests.

Payroll and subscription are the primary proof flows. Grants is a secondary expansion surface.

## Judge-Facing Proof

A reviewer can verify the core story in minutes:

- the payroll demo opens and shows a live payout flow on Canton
- the subscription demo opens and shows the same primitive in recurring billing
- the stack exposes live reads through an indexer/API layer
- the same workflow can be exercised repeatedly with smoke tests

## Validation Philosophy

For a hackathon submission, the strongest evidence is not vanity metrics. It is proof that:

- the product works live
- the same primitive supports more than one workflow
- the stack is reproducible
- the proof is visible without reading code

## User Validation Status

This folder does not yet capture formal builder interview notes.

The strongest current validation is live product proof: a reviewer can run the demos, inspect the state, and verify the same primitive across payroll and subscription.

If you have builder or reviewer quotes, add them here before final submission.

## Builder / Reviewer Feedback

This section is intentionally empty until you add real feedback.

Use it to capture at least one of the following before submission:

- who saw the demo
- what workflow they recognized immediately
- what they said was valuable
- whether they understood the payroll and subscription proof without help

Suggested format:

- Source:
- Date:
- What they saw:
- What they said:
- What it validated:

## Core Evidence

### 1. Live demo surfaces

OpenFluid ships three demo surfaces:

- Payroll / payout
- Subscription
- Grants

Payroll and subscription are the primary proof flows. Grants is the secondary expansion surface.

What this proves:

- judges can see the product in a browser
- the same stack supports both payout and billing flows

### 2. Contract layer is implemented

Relevant Daml primitives include:

- `StreamToken`
- `StreamAgreement`
- `DistributionPool`
- `PoolMembership`
- `StreamVault`
- `ConditionalStream`
- `Compliance`
- trigger-based automation

What this proves:

- the financial workflows exist at the ledger layer
- the same underlying primitive supports more than one workflow

### 3. SDK layer is implemented

The TypeScript SDK includes:

- client configuration
- ledger access helpers
- token management
- stream management
- pool management
- balance helpers
- generated Daml bindings

What this proves:

- app teams can integrate through a clean API
- product logic is not forced into raw ledger calls

### 4. Indexer/API layer is implemented

The indexer exposes read routes used by the demos and SDK-backed flows.

The repo documents and implements:

- health and readiness endpoints
- stream queries
- token queries
- pool queries
- balance lookups

What this proves:

- the UI and SDK can read useful data through a dedicated service layer

### 5. Demo actions are live

The subscription smoke test validates:

- frontend responds
- demo is in live mode
- initial subscription data is present
- create a subscription
- pause it
- resume it
- top it up
- cancel it

The payroll demo provides the payout counterpart.

## Repeatable Validation Commands

The repo already provides repeatable checks:

```bash
pnpm test
pnpm check:release
pnpm test:canton
pnpm test:subscription
pnpm demo
pnpm demo:payroll
pnpm demo:subscription
```

These commands serve as reproducible proof that the stack can be launched and exercised.

## What The Evidence Shows

The current evidence supports these claims:

- OpenFluid is not a concept-only hackathon entry.
- OpenFluid has working product surfaces across on-chain logic, read APIs, and UI demos.
- OpenFluid supports at least two live, user-actionable payment streams today through the same underlying primitive: payroll and subscription.
- OpenFluid has a credible path to broader payment stream use cases through grants and milestone releases.

## Suggested Submission Metrics

If the final submission form asks for metrics, the safest truthful metrics to provide are:

- Number of live proof flows demonstrated by the same primitive: 2
- Number of successful smoke-test scripts covering live flows: 2
- Number of live demo actions in the subscription flow: 5
- Number of live demo surfaces: 3
- Number of main repo validation commands: 6+
- Number of core contract primitives implemented: 6+
- Number of integrated layers: contracts, SDK, indexer, apps, scripts, docs

If you want to add stronger validation later, the best additions are:

- a short demo video
- 2 to 4 screenshots of the live apps
- a command log or terminal transcript for the smoke tests
- builder or reviewer feedback notes

## Validation Gaps To Fill Before Submission

To make this even stronger before the final submission, capture:

- a short demo video
- 2 to 4 screenshots of the live apps
- a command log or terminal transcript for the smoke tests
- a one-paragraph note on any builder feedback you already received

Those artifacts can be referenced from the MVP Materials and Pitch docs.
