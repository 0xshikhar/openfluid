<p align="center">
  <img src="https://raw.githubusercontent.com/canton-network/.github/main/assets/openfluid-logo.png" alt="OpenFluid" width="200"/>
</p>

<h1 align="center">OpenFluid</h1>

<p align="center">
  <strong>The payment streaming primitive for Canton</strong>
</p>

<p align="center">
  <a href="https://openfluid.xyz">
    <img src="https://img.shields.io/badge/Website-openfluid.xyz-success.svg" alt="Website"/>
  </a>
  <a href="https://www.loom.com/share/d726feab41be4e90bb3179bb0de0b557">
    <img src="https://img.shields.io/badge/Demo-Watch%20Video-ff6b6b.svg" alt="Demo Video"/>
  </a>
  <a href="https://deepwiki.com/0xshikhar/openfluid">
    <img src="https://img.shields.io/badge/Docs-DeepWiki-informational.svg" alt="DeepWiki"/>
  </a>
  <a href="./docs/README.md">
    <img src="https://img.shields.io/badge/Docs-Documentation-informational.svg" alt="Documentation"/>
  </a>
  <a href="https://opensource.org/licenses/Apache-2.0">
    <img src="https://img.shields.io/badge/License-Apache_2.0-blue.svg" alt="License"/>
  </a>
</p>

---

## Table of Contents

- [Overview](#overview)
- [Why OpenFluid](#why-openfluid)
- [How It Works](#how-it-works)
- [Core Primitives](#core-primitives)
- [Architecture](#architecture)
- [Reference Applications](#reference-applications)
- [Getting Started](#getting-started)
- [Commands](#commands)
- [Local URLs](#local-urls)
- [Security](#security)
- [Contributing](#contributing)
- [Project Status](#project-status)
- [License](#license)

---

## Overview

OpenFluid is an open-source platform for token payment streaming on the Canton Network. It provides the Daml contracts, TypeScript SDK, and live read layer needed to represent money as a stream wherever value needs to move over time—in other words, anywhere value should move continuously rather than as a one-off transfer.

### What OpenFluid Enables

OpenFluid serves as the shared infrastructure layer for products that need value to move continuously and predictably:

- **Payroll systems** that accrue and release compensation over time
- **Subscription billing** that charges on a recurring basis
- **Grant systems** that release funds by milestone or approval
- **Vesting systems** that lock and release assets on a schedule
- **Treasury systems** that disburse money under explicit controls

The goal is simple: make streaming money a first-class primitive that product teams can build on—without rebuilding the same streaming logic, balance tracking, and settlement handling for every new use case.

---

## Why OpenFluid

Canton provides a strong foundation for private financial workflows, but streaming money still requires substantial surrounding infrastructure:

- **Stream lifecycle logic** — create, pause, resume, top-up, cancel, settle
- **Balance and status tracking** — real-time balances, history, current state
- **Operator controls and permissions** — pause authority, liquidation handling
- **Live read access** — queries that stay aligned with the ledger
- **SDK bindings** — application-level interfaces for product teams

Building this plumbing repeatedly for each product is wasteful and error-prone. OpenFluid exists to make that machinery reusable at platform scale—defined once, reused anywhere value needs to move over time, with the ledger as the source of truth.

---

## How It Works

OpenFluid follows a layered architecture, with each layer independently deployable and testable:

```
┌─────────────────────────────────────────────────────────────┐
│                    REFERENCE APPLICATIONS                    │
│         Payroll Demo │ Subscription Demo │ Grants Demo       │
├─────────────────────────────────────────────────────────────┤
│                         OPENFLUID SDK                        │
│            Thin TypeScript wrappers over Daml               │
├─────────────────────────────────────────────────────────────┤
│                       API / READ LAYER                       │
│              Live state queries, balances, history          │
├─────────────────────────────────────────────────────────────┤
│                      DAML CONTRACT LAYER                     │
│   StreamToken │ StreamAgreement │ DistributionPool         │
│   ConditionalStream │ StreamVault │ Compliance              │
├─────────────────────────────────────────────────────────────┤
│                        CANTON NETWORK                        │
│      Participant Nodes │ Global Synchronizer │ CIP-56       │
└─────────────────────────────────────────────────────────────┘
```

### Implementation Approach

The current implementation uses:

- **API Layer (Option B):** Query Canton directly via the JSON API backed by Canton's built-in `JdbcIndexer`
- **SDK (Option C):** Generate TypeScript types from Daml via `daml codegen ts`

This approach keeps the implementation direct, testable, and aligned with the ledger.

---

## Core Primitives

| Primitive | Description |
|-----------|-------------|
| `StreamToken` | CIP-56-compatible wrapper that makes a Canton asset streamable |
| `StreamAgreement` | Core Daml contract for continuous flow between two parties |
| `DistributionPool` | One-to-many streaming with pool shares |
| `PoolMembership` | A member allocation inside a pool |
| `ConditionalStream` | Oracle-conditioned or milestone-gated stream |
| `StreamVault` | Escrow plus streaming for vesting and grant release |
| `Compliance` | Optional compliance and audit hooks |

These contracts form the protocol surface that the rest of the codebase builds on.

---

## Architecture

OpenFluid is structured as a **layered protocol stack** on top of Canton. Each layer is independently deployable and testable, with higher layers depending on lower ones but never the reverse.

```
┌──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                                           REFERENCE APPLICATIONS                                        │
│    ┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐                                                 │
│    │  Payroll Demo   │     │Subscription Demo│     │  Grants Demo    │         Next.js Frontends                       │
│    │   (Port 3001)   │     │   (Port 3002)   │     │   (Port 3003)   │                                                 │
│    └────────┬────────┘     └────────┬────────┘     └────────┬────────┘                                                 │
│             │                      │                      │                                                           │
│             └──────────────────────┼──────────────────────┘                                                           │
│                                    ▼                                                                                    │
├──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│                                                      OPENFLUID SDK                                                       │
│    ┌────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐   │
│    │   openfluid/sdk/src/                                                                                           │   │
│    │   ├── client.ts      → OpenFluidClient: connects to Canton participant node                                  │   │
│    │   ├── stream.ts      → StreamManager: create, cancel, pause, resume, modifyFlowRate, topUp                  │   │
│    │   ├── pool.ts        → PoolManager: create pools, add/remove members, claim accrued                          │   │
│    │   ├── token.ts       → TokenManager: wrap/unwrap CIP-56 assets, transfer, settle                            │   │
│    │   ├── vault.ts       → VaultManager: create vesting/escrow vaults, claim vested                             │   │
│    │   ├── events.ts      → EventListener: subscribe to StreamCreated, StreamCancelled, DepositWarning            │   │
│    │   └── balance.ts     → BalanceClient: compute real-time balances from on-ledger state                        │   │
│    └────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘   │
│                                    │                                                                                    │
│                                    ▼                                                                                    │
├──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│                                                    API / READ LAYER                                                     │
│    ┌────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐   │
│    │                                     OpenFluid Indexer Service (Node.js/Express)                               │   │
│    │   ┌─────────────────────────────────────────────────────────────────────────────────────────────────────────┐  │   │
│    │   │  REST Endpoints                                                                                          │  │   │
│    │   │  GET /streams/:id        → Query stream by ID                                                           │  │   │
│    │   │  GET /streams?party=X    → Query streams for a party                                                     │  │   │
│    │   │  GET /balance/:party/:asset → Compute real-time balance snapshot                                        │  │   │
│    │   │  GET /tokens/:owner       → Query stream tokens owned by a party                                        │  │   │
│    │   │  GET /pools/:id           → Query distribution pool                                                       │  │   │
│    │   │  GET /pools/:id/members   → Query pool members                                                           │  │   │
│    │   │  GET /health              → Health check                                                                │  │   │
│    │   └─────────────────────────────────────────────────────────────────────────────────────────────────────────┘  │   │
│    │                                                  │                                                              │   │
│    │                                    ┌──────────────┴──────────────┐                                             │   │
│    │                                    ▼                              ▼                                             │   │
│    │                         ┌─────────────────┐          ┌─────────────────┐                                    │   │
│    │                         │BalanceComputer  │          │  Cache Layer    │  (Lightweight cache for              │   │
│    │                         │(Real-time calc)│          │  (Short-lived)  │   repeated reads)                    │   │
│    │                         └────────┬────────┘          └────────┬────────┘                                    │   │
│    └──────────────────────────────────┼─────────────────────────┼───────────────────────────────────────────────┘   │
│                                       │                          │                                                    │
│                                       └──────────────────────────┘                                                    │
│                                                        │                                                              │
├──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│                                                   CANTON JSON API                                                       │
│                                              (Port 7575, JdbcIndexer)                                                   │
│                                                        │                                                              │
│                                                        ▼                                                              │
├────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│                                                 DAML CONTRACT LAYER                                                     │
│                                                                                                                          │
│    ┌────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐  │
│    │  StreamToken Template                                                                                          │  │
│    │  • Wraps CIP-56 asset → makes it streamable                                                                   │  │
│    │  • Fields: issuer, owner, asset, flowRate, lastSettled, balance, observers                                   │  │
│    │  • Choices: ComputeBalance, Settle, UpdateFlowRate, Transfer, Unwrap                                          │  │
│    └──────────────────────────────────┬───────────────────────────────────────────────────────────────────────────────┘  │
│                                       │                                                                               │
│          ┌────────────────────────────┴────────────────────────────┐                                                 │
│          ▼                                                        ▼                                                  │
│    ┌───────────────────┐                             ┌───────────────────┐                                           │
│    │ StreamAgreement   │                             │ DistributionPool  │                                           │
│    │ Template          │                             │ Template          │                                           │
│    │                   │                             │                   │                                           │
│    │ • 1-to-1 stream   │                             │ • 1-to-many      │                                           │
│    │ • Sender→Receiver│                             │   streaming       │                                           │
│    │ • deposit, status│                             │ • Pool shares    │                                           │
│    │ • Choices:       │                             │ • Choices:       │                                           │
│    │   CancelStream   │                             │   AddMember      │                                           │
│    │   PauseStream    │                             │   RemoveMember   │                                           │
│    │   ResumeStream   │                             │                   │                                           │
│    │   ModifyFlowRate│                             └───────────────────┘                                           │
│    │   TopUpDeposit   │                                       │                                                       │
│    │   CheckSolvency  │                                       ▼                                                       │
│    │   LiquidateStream                             ┌───────────────────┐                                           │
│    └───────────────────┘                             │ PoolMembership   │                                           │
│          │                                             │ Template         │                                           │
│          │                                             │                  │                                           │
│          └────────────────────────┐                    │ • Member share   │                                           │
│                                   ▼                     │ • flowRate      │                                           │
│                    ┌───────────────────────┐           │ • Choices:      │                                           │
│                    │   ConditionalStream   │           │   ComputeAccrued│                                          │
│                    │   Template            │           │   ClaimAccrued  │                                           │
│                    │                       │           └───────────────────┘                                           │
│                    │ • Oracle-triggered    │                                                                         │
│                    │ • Milestone-gated    │                    ┌─────────────────────────────────┐                   │
│                    │ • Manual approval    │                    │      Compliance Template       │                   │
│                    │ • TriggerTypes:      │                    │                                 │                   │
│                    │   OracleThreshold    │                    │  • KYC/AML verification        │                   │
│                    │   TimeBased          │                    │  • Jurisdiction                │                   │
│                    │   MilestoneBased     │                    │  • maxFlowRate                 │                   │
│                    │   ManualApproval     │                    │  • Choices: CheckValid         │                   │
│                    └───────────────────────┘                    │         UpdateKYC/AML         │                   │
│                                   │                             └─────────────────────────────────┘                   │
│                                   ▼                                                                                     │
│                    ┌───────────────────────┐                                                                         │
│                    │   StreamVault        │                                                                         │
│                    │   Template           │                                                                         │
│                    │                       │                                                                         │
│                    │ • Escrow + streaming│                                                                         │
│                    │ • Vesting schedule   │                                                                         │
│                    │ • Cliff support     │                                                                         │
│                    │ • Choices:          │                                                                         │
│                    │   ComputeVested     │                                                                         │
│                    │   ClaimVested       │                                                                         │
│                    │   RevokeVault       │                                                                         │
│                    └───────────────────────┘                                                                         │
│                                                                                                                          │
├────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│                                                   DAML TRIGGERS                                                         │
│    ┌─────────────────────────┐     ┌─────────────────────────┐     ┌─────────────────────────┐                       │
│    │      Sentinel          │     │    Oracle Checker       │     │    Auto-Renewal         │                       │
│    │   (Liquidation)        │     │   (ConditionalStream)  │     │   (Subscriptions)       │                       │
│    │                        │     │                         │     │                         │                       │
│    │ • Monitors sender      │     │ • Reads oracle contract│     │ • Checks end time       │                       │
│    │   solvency             │     │ • Adjusts flow rate    │     │ • Creates new stream    │                       │
│    │ • Auto-cancel         │     │ • Triggers start/stop  │     │   on expiration         │                       │
│    │   insolvent streams   │     │                         │     │                         │                       │
│    └─────────────────────────┘     └─────────────────────────┘     └─────────────────────────┘                       │
│                                                                                                                          │
├────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┤
│                                                   CANTON NETWORK                                                        │
│                                                                                                                          │
│    ┌────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐  │
│    │  Canton Participant Node                                                                                        │  │
│    │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐                         │  │
│    │  │   Party Alice   │  │   Party Bob     │  │   Party Operator│  │  Party Charlie  │    (Parties)             │  │
│    │  │                 │  │                 │  │    (OpenFluid)  │  │                 │                         │  │
│    │  │ • StreamToken   │  │ • StreamToken   │  │ • All contracts │  │ • PoolMember   │                         │  │
│    │  │ • StreamAgree   │  │ • StreamAgree   │  │   as operator   │  │                 │                         │  │
│    │  └─────────────────┘  └─────────────────┘  └─────────────────┘  └─────────────────┘                         │  │
│    │           │                    │                    │                    │                                   │  │
│    │           └────────────────────┴────────────────────┴────────────────────┘                                   │  │
│    │                                    │                                                                              │  │
│    │                                    ▼                                                                              │  │
│    │                         ┌─────────────────────────┐                                                           │  │
│    │                         │    JdbcIndexer          │   (PostgreSQL-backed index)                                │  │
│    │                         │    +                    │                                                           │  │
│    │                         │    Global Synchronizer  │   (Cross-subnet atomic settlement)                        │  │
│    │                         └─────────────────────────┘                                                           │  │
│    └──────────────────────────────────┬───────────────────────────────────────────────────────────────────────────────┘  │
│                                       │                                                                               │
│                                       ▼                                                                               │
│    ┌────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐  │
│    │                          CIP-56 Token Standard (Fungible Assets)                                             │  │
│    │  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐                         │  │
│    │  │ USDC Token      │  │ USDT Token      │  │ Custom Token    │  │ ...             │                         │  │
│    │  │ • Mint/Transfer │  │ • Mint/Transfer │  │ • Mint/Transfer │  │                 │                         │  │
│    │  │ • Operator perms│  │ • Operator perms│  │ • Operator perms│  │                 │                         │  │
│    │  └─────────────────┘  └─────────────────┘  └─────────────────┘  └─────────────────┘                         │  │
│    └────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘  │
│                                       │                                                                               │
│                                       ▼                                                                               │
│    ┌────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐  │
│    │                    Chainlink Oracle (Super Validator)                                                         │  │
│    │  ┌─────────────────────────────────────────────────────────────────────────────────────────────────────────┐  │  │
│    │  │ OraclePrice Template: feedKey (e.g., "ETH/USD"), price, updatedAt                                       │  │  │
│    │  │ Used by: ConditionalStream for dynamic flow rate adjustment and trigger conditions                      │  │  │
│    │  └─────────────────────────────────────────────────────────────────────────────────────────────────────────┘  │  │
│    └────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

### Layer Breakdown

| Layer | Implementation | Description |
|-------|---------------|-------------|
| **Reference Applications** | Next.js + React | Payroll, subscription, and grants demo frontends |
| **SDK** | TypeScript | Thin wrappers generated from Daml via `daml codegen ts` |
| **API / Read Layer** | Node.js + Express | Live state queries, balances, history via Canton JSON API |
| **Daml Contracts** | Daml | StreamToken, StreamAgreement, DistributionPool, ConditionalStream, StreamVault, Compliance |
| **Canton Network** | Canton | Participant nodes, JdbcIndexer, Global Synchronizer, CIP-56 tokens |

### Key Design Decisions

| Decision | Rationale |
|----------|-----------|
| Lazy settlement | Avoids writing to the ledger every second; balance computed on explicit Settle |
| Deposit buffer (4 hours) | Matches real-world tested buffer (inspired by Superfluid) |
| Operator as signatory | Needed to exercise LiquidateStream and UpdateFlowRate choices |
| NET flowRate on StreamToken | Consolidates all streams into one token per asset per party |
| Oracle as Canton contract | External HTTP calls would break Canton's privacy guarantee |

### Contract Hierarchy

The Daml contracts form a hierarchy where higher-level constructs build on lower ones:

```
StreamToken (wraps CIP-56 asset → makes it streamable)
     │
     ├── StreamAgreement (1-to-1 continuous stream)
     │        │
     │        ├── ConditionalStream (oracle/milestone gated variant)
     │        └── StreamVault (escrow + streaming combined)
     │
     └── DistributionPool (1-to-many stream via pool shares)
              │
              └── Compliance (regulatory hooks, optional plug-in)
```

### Privacy Model

OpenFluid leverages Canton's **subgraph-based privacy**:

- Stream contracts are only visible to parties named in `signatories` and `observers`
- Third parties (including other validators) cannot see stream amounts, flow rates, or party identities
- The Global Synchronizer coordinates cross-subnet atomic settlement without leaking data
- The indexer operates on behalf of a participant node — it only sees data that participant is authorized to see

### Fee Model

| Fee Type | Default | Description |
|----------|---------|-------------|
| Protocol fee | 0.1% of flow | Basis points on total tokens streamed, collected by operator |
| Liquidation reward | 10% of remaining deposit | Paid to Sentinel on liquidation |
| Stream creation | 0 | No upfront fee to create a stream |

All fee parameters are governance-controlled via Canton governance (CIP process).

For detailed architecture documentation, see [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md).

---

## Reference Applications

The project includes three reference applications that demonstrate the primitives in action:


### Subscription Demo
**StreamAgreement-backed SaaS billing**

- Create recurring subscription streams
- Handle pause, resume, top-up, and cancellation
- View live balance snapshots
- Track stream lifecycle in real time

### Payroll Demo
**DistributionPool-backed team payroll**

- Create payroll pools for teams or contractors
- Add members with allocations
- Stream payments continuously over time
- Pause, resume, and settle on demand
- Inspect balance and membership state in real time

### Grants Demo
**ConditionalStream and StreamVault milestone disbursement**

- Release funds on milestones
- Gate distribution behind approvals or conditions
- Model vesting and escrow-style flows
- Keep release history auditable

---

## Getting Started

### Prerequisites

- **Node.js** 18+
- **pnpm** 8+
- **Docker** for local Canton workflows

### Install and Run

```bash
# Install dependencies
pnpm install

# Start everything (Canton + Indexer + all demos)
pnpm demo
```

This command:
1. Builds the Daml contracts if needed
2. Starts Canton with the JSON API
3. Starts the OpenFluid indexer
4. Seeds the ledger with demo data
5. Launches all three demo applications

### Run a Single Demo

```bash
pnpm demo:payroll
pnpm demo:subscription
pnpm demo:grants
```

---

## Commands

### Development

```bash
pnpm dev              # Start all demos in development mode
pnpm dev:payroll     # Start payroll demo only
pnpm dev:subscription
pnpm dev:grants
```

### Build

```bash
pnpm build              # Build everything
pnpm build:contracts   # Build Daml contracts
pnpm build:sdk         # Build TypeScript SDK
pnpm build:indexer     # Build indexer
pnpm build:apps       # Build demo applications
```

### Testing

```bash
pnpm test              # Run all tests
pnpm test:contracts    # Test Daml contracts
pnpm test:sdk         # Test SDK
pnpm test:indexer     # Test indexer
pnpm test:canton      # Test Canton integration
pnpm test:subscription
```

### Runtime

```bash
pnpm start                # Start all services
pnpm start:canton        # Start Canton node
pnpm start:indexer       # Start indexer
pnpm start:payroll       # Start payroll demo
pnpm start:subscription   # Start subscription demo
pnpm start:grants         # Start grants demo
```

### Validation

```bash
pnpm check:release       # Run release validation checks
```

---

## Local URLs

| Service | URL |
|---------|-----|
| Indexer API | `http://127.0.0.1:3000` |
| Payroll Demo | `http://127.0.0.1:3001` |
| Subscription Demo | `http://127.0.0.1:3002` |
| Grants Demo | `http://127.0.0.1:3003` |
| Canton JSON API | `http://127.0.0.1:7575` |

---

## Security

For detailed security model documentation, see [docs/SECURITY_MODEL.md](./docs/SECURITY_MODEL.md).

The main security posture is architectural:

- Keep lifecycle logic in contracts (ledger as source of truth)
- Keep reads aligned with the ledger
- Keep app code thin
- Avoid shadow state where the ledger should be authoritative

### Liquidation Model

Inspired by Superfluid's liquidation buffer mechanism:

1. **Deposit required** — Senders must lock a minimum deposit (`flowRate × 4 hours`) to protect receivers
2. **Warning threshold** — If projected balance reaches zero within 1 hour, a `DepositWarning` event is emitted
3. **Automatic liquidation** — If a stream becomes insolvent, the Sentinel (Daml Trigger) automatically cancels the stream
4. **Liquidation reward** — A portion of the remaining deposit is paid to the operator running the Sentinel

---

## Contributing

The repository is organized so changes stay local to the layer they affect:

1. **Contract changes** → `contracts/`
2. **SDK changes** → `sdk/`
3. **Read-layer changes** → `indexer/`
4. **Demo changes** → `apps/`
5. **Seed and validation changes** → `scripts/`

If you extend the protocol, update the demos and documentation to reflect the behavior change.

### Repository Layout

```
openfluid/
├── contracts/      # Daml contracts and contract tests
├── sdk/            # TypeScript SDK and generated contract types
├── indexer/       # Live read layer and API surface
├── apps/          # Payroll, subscription, and grants demos
├── scripts/       # Seed, demo, and validation scripts
├── docs/          # Architecture, specs, and runbooks
└── README.md      # Project overview
```

---

## Project Status

OpenFluid is organized as a working MVP platform:

- ✅ The protocol surface is defined in Daml
- ✅ The SDK exposes contract behavior to applications
- ✅ The indexer provides live reads and balance visibility
- ✅ The reference apps validate the primitive in product-shaped workflows
- 🚧 Production-ready deployment configurations under active development

---

## Documentation

| Document | Description |
|----------|-------------|
| [docs/README.md](./docs/README.md) | Project README and getting started |
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | System architecture and design |
| [docs/SPECS.md](./docs/SPECS.md) | Daml contract specifications |
| [docs/DAML_CONTRACT_SPECS.md](./docs/DAML_CONTRACT_SPECS.md) | Alternative contract specs |
| [docs/SDK_DESIGN.md](./docs/SDK_DESIGN.md) | SDK design and API reference |
| [docs/INDEXER_DESIGN.md](./docs/INDEXER_DESIGN.md) | Indexer design and implementation |
| [docs/SECURITY_MODEL.md](./docs/SECURITY_MODEL.md) | Security model and threat analysis |
| [docs/IMPLEMENTATION_PHASES.md](./docs/IMPLEMENTATION_PHASES.md) | Implementation roadmap |
| [docs/DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md) | Deployment instructions |
| [docs/TESTING_GUIDE.md](./docs/TESTING_GUIDE.md) | Testing strategies and guides |

### External Resources

- [DeepWiki](https://deepwiki.com/0xshikhar/openfluid) - Interactive code visualization and exploration |

### Demo Runbooks

- [apps/payroll-demo/README.md](./apps/payroll-demo/README.md)
- [apps/subscription-demo/README.md](./apps/subscription-demo/README.md)

---

## License

OpenFluid is licensed under the Apache License 2.0. See the [LICENSE](./LICENSE) file for details.

---

<p align="center">
  Built on <a href="https:// canton.io">Canton</a> · Built with 🌀 by the OpenFluid Team
</p>