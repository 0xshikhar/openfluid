# OpenFluid Security Model

> Current focus: pre-audit hardening for the Canton testnet submission path.

## Scope

This document tracks the security assumptions and controls for the current OpenFluid repo:

- Daml contract layer
- SDK and indexer query surface
- Next.js reference applications
- Local and testnet release workflow

## Current Controls

| Control | Status | Notes |
|---|---|---|
| Daml signatory / observer model | Implemented | Templates restrict actions to the intended parties |
| Deposit escrow / liquidation path | Implemented | Stream deposits are enforced in the contract layer |
| Server-side Canton access for demos | Implemented | Grants, payroll, and subscription use server routes for live reads/actions |
| Input validation on REST routes | Implemented | `zod` validation is used in the indexer routes |
| Mock fallback for demos | Implemented | Local fallback keeps the UI usable without Canton |
| Live smoke test | Implemented | `scripts/test-canton.sh` verifies a real Canton path when configured |
| Public grant assets | Pending | Proposal, team roles, and launch narrative still need final polish |

## Threat Model

| Threat | Mitigation | Status |
|---|---|---|
| Deposit manipulation | Deposits are locked and only resolved through the stream contract flow | Covered |
| Unauthorized flow-rate change | `UpdateFlowRate` stays operator-only on the token layer | Covered |
| Compliance bypass | Compliance checks are embedded into proposal acceptance and stream mutation choices | Covered |
| Fake liquidation | Liquidation requires an insolvent solvency check path | Covered |
| REST injection | Routes validate `party`, `asset`, `streamId`, and `poolId` inputs | Covered |
| Browser-side ledger access | Demos no longer import SDK ledger code in client bundles | Covered |
| Stale namespace / party mismatch | Smoke test resolves parties dynamically from the current participant namespace | Covered |
| Broken live Canton config | `test:canton` and `check:release` verify the current environment before a release | Covered |

## Residual Risks

| Risk | Why it matters | Next step |
|---|---|---|
| Daml package still depends on `daml-script` | Increases package size on ledger upload | Split tests into a separate package in a later cleanup pass |
| Live Canton test is opt-in | The default CI path does not enforce a live participant | Add a dedicated gated smoke job in CI |
| Grants live data is still demo-oriented | The route is buildable, but not yet production-hardened for external use | Validate on a real participant and lock down deployment inputs |

## Release Checklist

1. Run `pnpm build`.
2. Run `pnpm test`.
3. Run `pnpm build:apps`.
4. Run `pnpm test:canton` with a real Canton participant and token.
5. Confirm the demo apps load live data through server routes.
6. Confirm no client bundle imports ledger or crypto-only SDK code.
7. Review `docs/GRANT_PROPOSAL.md` and `docs/TEAM_AND_ROLES.md` before submission.

## Audit Targets

- No unnecessary signatories or observers
- No external-data-driven `error` calls without validation
- No client-side direct ledger access
- No unreviewed environment-variable fallbacks in release docs
- No skipped live path before testnet submission
