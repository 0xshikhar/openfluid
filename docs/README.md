# OpenFluid

> Real-time programmable payment streaming protocol for the Canton Network

## What is OpenFluid?

OpenFluid is an open-source, privacy-preserving, programmable payment streaming protocol built natively on Canton using Daml smart contracts. It brings continuous value transfer to Canton with private-by-default streams, multi-party contract logic, and oracle-conditioned stream flows.

## Core Primitives

| Primitive | Description |
|---|---|
| `StreamToken` | CIP-56-compatible wrapper that makes any Canton asset streamable |
| `StreamAgreement` | Core Daml contract defining continuous flow between two parties |
| `DistributionPool` | One-to-many streaming: one sender, multiple recipients |
| `ConditionalStream` | Oracle-conditioned or milestone-gated stream with programmable triggers |
| `StreamVault` | Escrow plus streaming for vesting and grant release |

## Documentation Index

| Doc | Description |
|---|---|
| [`docs/ARCHITECTURE.md`](./ARCHITECTURE.md) | Canonical system architecture and MVP data flow |
| [`docs/IMPLEMENTATION_PHASES.md`](./IMPLEMENTATION_PHASES.md) | Phase-by-phase MVP build plan |
| [`docs/SPECS.md`](./SPECS.md) | Canonical Daml contract source of truth |
| [`docs/DAML_CONTRACT_SPECS.md`](./DAML_CONTRACT_SPECS.md) | Compatibility alias for the contract specs |
| [`docs/SDK_DESIGN.md`](./SDK_DESIGN.md) | TypeScript SDK architecture and API reference |
| [`docs/INDEXER_DESIGN.md`](./INDEXER_DESIGN.md) | MVP API layer and direct-query design |
| [`docs/SECURITY_MODEL.md`](./SECURITY_MODEL.md) | Threat model, hardening plan, and release checklist |
| [`docs/GRANT_PROPOSAL.md`](./GRANT_PROPOSAL.md) | Draft grant submission narrative and milestones |
| [`docs/TEAM_AND_ROLES.md`](./TEAM_AND_ROLES.md) | Submission-ready team role matrix |
| [`docs/mvp/CANTON_2_MVP_INTEGRATION_GUIDE.md`](./mvp/CANTON_2_MVP_INTEGRATION_GUIDE.md) | Minimum viable Canton 2.10.2 integration path |
| [`docs/production/INDEXER_DESIGN_prod.md`](./production/INDEXER_DESIGN_prod.md) | Later production indexer track |
| [`docs/production/SDK_Design_prod.md`](./production/SDK_Design_prod.md) | Later production SDK track |

> MVP planning uses `docs/ARCHITECTURE.md`, `docs/IMPLEMENTATION_PHASES.md`, `docs/SPECS.md`, `docs/SDK_DESIGN.md`, and `docs/INDEXER_DESIGN.md` as the active set of source documents. Security and grant-prep now live in `docs/SECURITY_MODEL.md`, `docs/GRANT_PROPOSAL.md`, and `docs/TEAM_AND_ROLES.md`. The `docs/production/*` files are the later canonical production track.

## Demo Runbooks

- [Payroll demo README](../apps/payroll-demo/README.md)
- [Subscription demo README](../apps/subscription-demo/README.md)
- [Root project README](../README.md)

## MVP Architecture

For MVP speed, OpenFluid uses:

- `Option B` for the API layer: query Canton directly via the JSON API backed by Canton’s built-in `JdbcIndexer`
- `Option C` for the SDK: generate TypeScript types from Daml via `daml codegen ts`

```text
┌─────────────────────────────────────────────────────┐
│                   CANTON NETWORK                    │
│   Participant Node → JdbcIndexer → JSON API         │
└─────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────┐
│              OPENFLUID API LAYER (B)                │
│    Direct query via Canton JSON API + cache         │
└─────────────────────────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────┐
│                 OPENFLUID SDK (C)                   │
│         daml codegen ts → Generated Types          │
└─────────────────────────────────────────────────────┘
```

## Repository Structure

```text
openfluid/
├── daml/
├── sdk/
├── indexer/
├── apps/
├── docs/
├── scripts/
└── README.md
```

## Tech Stack

- Smart contracts: Daml
- Network: Canton Network
- Token standard: CIP-56
- SDK: TypeScript with Daml codegen
- Reference app frontend: Next.js + React
- MVP API layer: Canton JSON API

## Scope Notes

- The MVP plan keeps the full contract surface in scope.
- The MVP architecture stays `Option B + Option C`.
- The production docs are intentionally separated so the MVP plan does not inherit custom-indexer assumptions.
