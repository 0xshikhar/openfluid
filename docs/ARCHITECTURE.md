# OpenFluid — System Architecture

---

## 1. Overview

OpenFluid is structured as a **layered protocol stack** on top of Canton. Each layer is independently deployable and testable, and higher layers depend on lower ones but never the reverse.

> **Note (2026-04-12):** For MVP speed, we use Option B (API Layer) and Option C (SDK). The production track lives under `docs/production/*` and is not the source of truth for MVP planning.

```
┌─────────────────────────────────────────────────────────────┐
│                  REFERENCE APPLICATIONS                      │
│   Payroll Demo │ Grants Demo │ Subscription Demo             │
├─────────────────────────────────────────────────────────────┤
│                    OPENFLUID SDK (Option C)                 │
│   Generated from Daml → Thin Wrappers → Clean API            │
├─────────────────────────────────────────────────────────────┐
│                    API LAYER (Option B)                     │
│   Canton JSON API → Query Directly → REST Endpoints          │
├─────────────────────────────────────────────────────────────┤
│                   DAML CONTRACT LAYER                        │
│  StreamToken │ StreamAgreement │ DistributionPool            │
│  ConditionalStream │ StreamVault │ Compliance                │
├─────────────────────────────────────────────────────────────┤
│                     CANTON NETWORK                           │
│  Participant Nodes │ Global Synchronizer │ CIP-56 Tokens     │
│  Chainlink Oracle (Super Validator)                          │
└─────────────────────────────────────────────────────────────┘
```

### Option B + Option C (MVP)

For fastest path to MVP and grant acquisition:

| Layer | Option | Description |
|-------|--------|-------------|
| API Layer | B | Query Canton directly via JSON API backed by JdbcIndexer, no custom event processing |
| SDK | C | `daml codegen ts` → Generated TypeScript → Thin wrappers |

This reduces implementation from 20 weeks to ~15 weeks.

---

## 2. Canton Network Layer

### 2.1 Participant Nodes

OpenFluid runs on Canton participant nodes, while parties remain identities on those nodes. Canton's subgraph privacy model ensures:

- Stream contracts are only visible to the parties named in the contract's `observers` and `signatories` fields.
- Third parties (including other validators) cannot see stream amounts, flow rates, or party identities.
- The Global Synchronizer coordinates cross-subnet atomic settlement without leaking data.

### 2.2 CIP-56 Token Standard

All streamable assets in OpenFluid are **CIP-56 compatible tokens**. The `StreamToken` contract wraps any CIP-56 asset into a streamable form. CIP-56 defines:

- Fungible token lifecycle (mint, transfer, burn)
- Operator permissions
- Metadata and decimals

OpenFluid extends CIP-56 with streaming-specific fields (flow rate, accumulated balance, last settlement timestamp).

### 2.3 Global Synchronizer

Canton's Global Synchronizer enables **atomic cross-subnet operations**. OpenFluid uses this for:

- Atomic stream-vs-stream swaps (A streams to B, B streams back to A simultaneously)
- Cross-subnet distribution pool settlement
- Multi-asset stream bundles

### 2.4 Chainlink Oracle Integration

Chainlink joined Canton as a Super Validator in September 2025. OpenFluid's `ConditionalStream` primitive reads Chainlink oracle values directly from Canton contracts to:

- Adjust flow rate dynamically (e.g., stream in USD-equivalent by reading ETH/USD price)
- Trigger stream start/stop based on price thresholds
- Rate-convert multi-asset streams in real time

---

## 3. Daml Contract Layer

### 3.1 Contract Hierarchy

```
StreamToken  (wraps CIP-56 asset → makes it streamable)
     │
     ├── StreamAgreement  (1-to-1 continuous stream)
     │        │
     │        ├── ConditionalStream  (oracle/milestone gated variant)
     │        └── StreamVault        (escrow + streaming combined)
     │
     └── DistributionPool  (1-to-many stream via pool shares)
              │
              └── Compliance  (regulatory hooks, optional plug-in)
```

### 3.2 StreamToken Contract

**Purpose:** Wraps any CIP-56 token to make it "streamable." Tracks the real-time balance of each holder by computing accrued flow since last settlement.

**Key fields:**
```
template StreamToken
  with
    issuer        : Party           -- token issuer / protocol operator
    owner         : Party           -- current holder
    asset         : CIP56AssetId    -- underlying CIP-56 asset
    flowRate      : Decimal         -- tokens per second (can be 0 if static)
    lastSettled   : Time            -- timestamp of last on-chain settlement
    balance       : Decimal         -- static balance at lastSettled time
    observers     : [Party]         -- who can view this token contract
```

**Key choices:**
- Balance is computed off-chain as: `realBalance = balance + flowRate × (now - lastSettled)`
- Settlement (writing the computed balance back on-chain) happens on explicit actions (transfer, close stream, checkpoint)
- This avoids on-chain computation every second — critical for Canton's ledger model

### 3.3 StreamAgreement Contract

**Purpose:** Core bilateral stream. Sender continuously transfers `flowRate` tokens/second to receiver. Either party can modify or cancel.

**Key fields:**
```
template StreamAgreement
  with
    streamId      : Text            -- unique stream identifier
    sender        : Party
    receiver      : Party
    operator      : Party           -- protocol operator (fee collection, governance)
    token         : StreamToken     -- the StreamToken contract ID being streamed
    flowRate      : Decimal         -- tokens per second
    startTime     : Time
    endTime       : Optional Time   -- None = indefinite stream
    deposit       : Decimal         -- required upfront deposit (liquidation buffer)
    status        : StreamStatus    -- Active | Paused | Cancelled | Completed
    complianceRef : Optional ContractId Compliance
```

**Key choices:**
- Senders must lock a **deposit** (minimum 4 hours of flow) to protect receivers from under-funded streams
- Streams can be `Paused` and resumed — accrual stops during pause
- `operator` party collects a configurable protocol fee (basis points, set by governance)

### 3.4 DistributionPool Contract

**Purpose:** One sender streams to N receivers proportionally via pool shares. Receivers hold `PoolMembership` contracts that define their share weight.

**Contracts:**
```
template DistributionPool
  with
    poolId        : Text
    admin         : Party           -- pool creator
    operator      : Party
    token         : StreamToken
    flowRate      : Decimal         -- total pool flow rate
    totalUnits    : Decimal         -- total share units issued
    members       : [Party]

template PoolMembership
  with
    poolId        : Text
    member        : Party
    units         : Decimal         -- member's share units
    claimedUpTo   : Time            -- last claim timestamp
```

**How distribution works:**
- Each member's effective flow rate = `(units / totalUnits) × poolFlowRate`
- Members can `ClaimAccrued` at any time to settle their balance on-chain
- Members can be added/removed by pool admin; removing a member triggers immediate settlement

### 3.5 ConditionalStream Contract

**Purpose:** A `StreamAgreement` variant that starts, stops, or changes rate based on oracle data or on-chain conditions.

**Trigger types:**
```
data TriggerType
  = OracleThreshold { oracleKey: Text, operator: ComparisonOp, value: Decimal }
  | TimeBased       { activateAt: Time, deactivateAt: Optional Time }
  | MilestoneBased  { milestoneContractId: ContractId MilestoneRecord }
  | ManualApproval  { approvers: [Party], requiredCount: Int }
```

**How oracle triggers work:**
- The Chainlink oracle contract on Canton exposes price feeds as canton contracts
- `ConditionalStream` holds a reference to the oracle contract ID
- The stream's Daml trigger checks oracle value on each Canton block and invokes rate adjustment choices

### 3.6 StreamVault Contract

**Purpose:** Combines escrow + streaming. Funds are locked in the vault, then released as a continuous stream over a defined vesting/release period.

```
template StreamVault
  with
    vaultId       : Text
    depositor     : Party
    beneficiary   : Party
    operator      : Party
    totalAmount   : Decimal
    vestingStart  : Time
    vestingEnd    : Time
    cliffTime     : Optional Time   -- nothing released before cliff
    released      : Decimal         -- amount already streamed out
    token         : StreamToken
```

**Use cases:** Token vesting, grant tranching, salary advance programs.

### 3.7 Compliance Contract

**Purpose:** Optional plug-in for streams that require regulatory compliance enforcement.

```
template Compliance
  with
    streamId          : Text
    complianceOfficer : Party
    jurisdiction      : Text
    kycVerified       : Bool
    amlApproved       : Bool
    maxFlowRate       : Optional Decimal     -- regulatory flow cap
    allowedCounterparties : [Party]
    expiresAt         : Optional Time
```

Streams with a `complianceRef` will not execute `Transfer` choices unless the linked Compliance contract is valid (not expired, KYC verified, within flow limits).

---

## 4. Indexer + REST API Layer

### 4.1 Purpose

The MVP API layer queries Canton directly through the built-in JdbcIndexer-backed JSON API. It exposes the current on-ledger view and computes balance snapshots on demand, with a lightweight cache for repeated reads.

### 4.2 Architecture

```
Canton participant node
          │
          ▼
    JdbcIndexer + PostgreSQL
          │
          ▼
    Canton JSON API
          │
          ▼
    OpenFluid API Layer (Node.js / Express)
          │
    ┌─────┴──────────────────────────────┐
    │ GET /streams/:id                   │
    │ GET /streams?party=:party          │
    │ GET /balance/:party/:asset         │
    │ GET /tokens/:owner                 │
    │ GET /pools/:id                     │
    │ GET /pools/:id/members             │
    │ GET /health                        │
    └─────────────────────────────────────┘
```

### 4.3 Real-time Balance Computation

The API layer computes a balance snapshot from the latest on-ledger `StreamToken` state and the elapsed time since `lastSettled`. It does not maintain its own event store in the MVP path.

---

## 5. SDK Layer (TypeScript)

### 5.1 SDK Design Goals

- **Simple to use** — `openfluid.stream.create(...)` should be the entry point, not raw Daml choices
- **Type-safe** — full TypeScript types generated from Daml contract definitions
- **Polling-friendly** — query on demand and cache short-lived balance snapshots
- **Testable** — sandbox mode for local Daml Script testing

### 5.2 Core SDK Modules

```
openfluid/sdk/src/
├── client.ts        -- OpenFluidClient: connects to Canton participant node
├── stream.ts        -- StreamManager: create, cancel, pause, resume streams
├── pool.ts          -- PoolManager: create pools, manage membership, claim
├── token.ts         -- TokenManager: wrap/unwrap CIP-56 assets
├── vault.ts         -- VaultManager: create vesting / escrow vaults
├── events.ts        -- EventListener: subscribe to stream events
├── balance.ts       -- BalanceClient: compute real-time balances
└── types.ts         -- All TypeScript type definitions
```

### 5.3 Key SDK APIs (design intent)

```typescript
// Initialize client
const client = new OpenFluidClient({
  participantUrl: "https://participant.canton.example.com",
  token: "<JWT auth token>",
  party: "Alice::canton-party-id"
});

// Create a stream
const stream = await client.stream.create({
  receiver: "Bob::canton-party-id",
  asset: "USDC::cip56-asset-id",
  flowRatePerSecond: 0.001,        // 0.001 USDC/second = ~86.4 USDC/day
  deposit: 1.0,                    // 1 USDC upfront deposit
});

// Get real-time balance
const balance = await client.balance.realtime("Alice::canton-party-id", "USDC");

// Listen to stream events
client.events.on("StreamCreated", (event) => { ... });
client.events.on("StreamCancelled", (event) => { ... });
client.events.on("DepositWarning", (event) => { ... });

// Create a distribution pool
const pool = await client.pool.create({
  asset: "USDC::cip56-asset-id",
  flowRatePerSecond: 0.01,
});
await client.pool.addMember(pool.id, "Charlie::canton-party-id", 100); // 100 units
await client.pool.addMember(pool.id, "Dave::canton-party-id", 50);     // 50 units
```

---

## 6. Reference Applications Layer

### 6.1 Payroll Demo

- **Actors:** Employer (sender), Employees (receivers)
- **Flow:** Employer creates a DistributionPool; employees are pool members; salaries stream per second
- **Key features:** Pause/resume for leave, real-time balance dashboard, CSV export of accrued wages

### 6.2 Grants Demo

- **Actors:** Grantor (sender), Grantee (receiver), Milestone Oracle
- **Flow:** StreamVault locks grant amount; ConditionalStream releases tranche on milestone approval
- **Key features:** Milestone submission interface, compliance officer approval workflow, audit trail

### 6.3 Subscription Demo

- **Actors:** Subscriber (sender), Service Provider (receiver)
- **Flow:** StreamAgreement with monthly end time; auto-renewal option via Daml Trigger
- **Key features:** Cancel anytime (deposit refunded), usage-based rate adjustment, invoice generation

---

## 7. Privacy Model

Canton's ledger privacy is **subgraph-based**: each party only sees contracts where they are a `signatory` or `observer`. OpenFluid enforces:

- Stream contracts name only `sender`, `receiver`, and `operator` as observers
- Pool membership contracts are only visible to the pool admin and the member
- Compliance contracts are visible to `sender`, `receiver`, `operator`, and `complianceOfficer`
- No contract exposes party balances or flow rates to non-participants
- The indexer operates on behalf of a participant node — it only sees data that participant is authorized to see

---

## 8. Liquidation / Solvency Model

Inspired by Superfluid's liquidation buffer mechanism:

1. When creating a stream, sender locks a **minimum deposit** = `flowRate × depositBufferSeconds` (default: 4 hours of flow)
2. The indexer monitors all outgoing streams for each sender's projected balance
3. If projected balance reaches zero within the next `warningThresholdSeconds` (default: 1 hour), a `DepositWarning` event is emitted to the sender
4. If a stream becomes insolvent (sender balance < 0 projected), the **Sentinel** (a Daml Trigger running as the operator) automatically cancels the stream and transfers the remaining deposit to the receiver as compensation
5. A portion of the deposit is kept by the operator as a **liquidation reward** (incentive to run Sentinels)

---

## 9. Fee Model

| Fee Type | Default | Description |
|---|---|---|
| Protocol fee | 0.1% of flow | Basis points on total tokens streamed, collected by operator |
| Liquidation reward | 10% of remaining deposit | Paid to Sentinel on liquidation |
| Stream creation | 0 | No upfront fee to create a stream |

All fee parameters are governance-controlled via Canton governance (CIP process).

---

## 10. Deployment Architecture (Production)

```
┌──────────────────────────────────────────────────────────┐
│                  OPENFLUID OPERATOR NODE                  │
│                                                           │
│  Canton Participant Node  ←→  Global Synchronizer         │
│         │                                                 │
│  OpenFluid Daml Contracts (deployed on participant)       │
│         │                                                 │
│  Daml Triggers (Sentinel, Oracle Checker, Auto-renew)     │
│         │                                                 │
│  Indexer Service  →  PostgreSQL  →  REST API (port 3001)  │
│                                                           │
└──────────────────────────────────────────────────────────┘
         │
         │ HTTP
         ▼
┌────────────────────┐      ┌──────────────────────┐
│   OpenFluid SDK    │      │  Reference Apps       │
│   (TypeScript)     │      │  (Next.js frontend)   │
└────────────────────┘      └──────────────────────┘
```
