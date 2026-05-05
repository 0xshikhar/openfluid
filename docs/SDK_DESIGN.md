# OpenFluid — SDK Design (Option C: Code-Generated, Decimal-First)

> This document defines the SDK architecture using Option C (Daml Codegen) for fastest MVP development. Public monetary and flow values are Decimal strings end-to-end.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                      DAML CONTRACTS                             │
│  StreamToken.daml  →  StreamAgreement.daml  →  DistributionPool│
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    CODE GENERATION                               │
│  daml codegen ts → Generated TypeScript types                  │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    OPENFLUID SDK (v1)                          │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                    Generated Layer                       │    │
│  │  - StreamToken (type)                                   │    │
│  │  - StreamAgreement (type)                               │    │
│  │  - DistributionPool (type)                              │    │
│  │  - All choice argument types                            │    │
│  └─────────────────────────────────────────────────────────┘    │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                    Wrapper Layer                         │    │
│  │  - OpenFluidClient (main entry)                          │    │
│  │  - StreamManager                                        │    │
│  │  - TokenManager                                         │    │
│  │  - PoolManager                                          │    │
│  │  - BalanceClient                                        │    │
│  └─────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    DEVELOPER API                                │
│  const stream = await client.streams.get('stream-001');        │
│  await client.streams.create({ receiver: 'Bob', flowRate: ... });│
└─────────────────────────────────────────────────────────────────┘
```

---

## Directory Structure

```
sdk/
├── src/
│   ├── generated/           # Auto-generated from Daml
│   │   ├── types/
│   │   │   ├── StreamToken.ts
│   │   │   ├── StreamAgreement.ts
│   │   │   ├── StreamProposal.ts
│   │   │   ├── DistributionPool.ts
│   │   │   ├── PoolMembership.ts
│   │   │   └── index.ts
│   │   └── choiceArgs/
│   │       ├── AcceptProposal.ts
│   │       ├── CancelStream.ts
│   │       └── index.ts
│   │
│   ├── wrapper/            # Thin wrappers around generated types
│   │   ├── client.ts       # OpenFluidClient
│   │   ├── streams.ts      # StreamManager
│   │   ├── tokens.ts       # TokenManager
│   │   ├── pools.ts        # PoolManager
│   │   └── balance.ts     # BalanceClient
│   │
│   ├── ledger/             # Canton Ledger API connection
│   │   ├── client.ts       # Ledger client wrapper
│   │   └── queries.ts      # Query helpers
│   │
│   └── index.ts            # Public exports
│
├── scripts/
│   └── generate-types.sh   # Run daml codegen ts
│
├── package.json
└── tsconfig.json
```

---

## Generated Types (from Daml)

When you run `daml codegen ts`, it generates TypeScript types like:

```typescript
// generated/types/StreamAgreement.ts
export interface StreamAgreement {
  streamId: string;
  sender: string;
  receiver: string;
  operator: string;
  asset: string;
  flowRate: string;  // Decimal as string
  startTime: string; // ISO timestamp
  endTime: string | null;
  deposit: string;
  status: 'StreamActive' | 'StreamPaused' | 'StreamCancelled' | 'StreamCompleted' | 'StreamLiquidated';
  senderTokenCid: string;
  receiverTokenCid: string;
  pausedAt: string | null;
}

// generated/types/StreamProposal.ts
export interface StreamProposal {
  streamId: string;
  sender: string;
  receiver: string;
  operator: string;
  asset: string;
  flowRate: string;
  startTime: string;
  endTime: string | null;
  deposit: string;
  senderTokenCid: string;
  receiverTokenCid: string;
}
```

```typescript
// generated/choiceArgs/AcceptProposal.ts
export interface AcceptProposal {
  // No arguments needed
}

// generated/choiceArgs/CancelStream.ts
export interface CancelStream {
  canceller: string;
}
```

---

## Wrapper Layer (Thin Business Logic)

The wrapper adds convenience methods without hiding the generated types:

```typescript
// wrapper/client.ts
import { LedgerClient } from '../ledger/client';
import * as t from '../generated/types';

export interface OpenFluidConfig {
  participantUrl: string;
  ledgerId: string;
  party: string;
  token: string;
}

export class OpenFluidClient {
  private ledger: LedgerClient;
  
  public streams: StreamManager;
  public tokens: TokenManager;
  public pools: PoolManager;
  public balance: BalanceClient;

  constructor(config: OpenFluidConfig) {
    this.ledger = new LedgerClient(config);
    this.streams = new StreamManager(this.ledger);
    this.tokens = new TokenManager(this.ledger);
    this.pools = new PoolManager(this.ledger);
    this.balance = new BalanceClient(this.ledger);
  }
}
```

```typescript
// wrapper/streams.ts
import { LedgerClient } from '../ledger/client';
import * as t from '../generated/types';

export class StreamManager {
  constructor(private ledger: LedgerClient) {}

  async get(streamId: string): Promise<t.StreamAgreement | null> {
    return this.ledger.queryContract(
      'StreamAgreement',
      (contract: t.StreamAgreement) => contract.streamId === streamId
    );
  }

  async create(params: {
    receiver: string;
    flowRate: string;
    deposit?: string;
    asset: string;
    senderTokenCid: string;
    receiverTokenCid: string;
  }): Promise<t.StreamAgreement> {
    // Create StreamProposal first
    const proposal = await this.ledger.createContract('StreamProposal', {
      streamId: generateStreamId(),
      sender: this.ledger.party,
      receiver: params.receiver,
      operator: process.env.OPERATOR_PARTY!,
      asset: params.asset,
      flowRate: params.flowRate,
      startTime: new Date().toISOString(),
      endTime: null,
      deposit: params.deposit ?? calculateMinDeposit(params.flowRate),
      senderTokenCid: params.senderTokenCid,
      receiverTokenCid: params.receiverTokenCid,
    });

    // Operator accepts proposal (in production, this is a Trigger)
    const accepted = await this.ledger.exercise(
      'StreamProposal',
      proposal.contractId,
      'AcceptProposal',
      {}
    );

    return accepted.created[0].data as t.StreamAgreement;
  }

  async cancel(streamId: string): Promise<void> {
    const stream = await this.get(streamId);
    if (!stream) throw new Error('Stream not found');

    await this.ledger.exercise(
      'StreamAgreement',
      stream.contractId,
      'CancelStream',
      { canceller: this.ledger.party }
    );
  }

  async pause(streamId: string): Promise<void> {
    const stream = await this.get(streamId);
    await this.ledger.exercise(
      'StreamAgreement',
      stream.contractId,
      'PauseStream',
      {}
    );
  }

  async resume(streamId: string): Promise<void> {
    const stream = await this.get(streamId);
    await this.ledger.exercise(
      'StreamAgreement',
      stream.contractId,
      'ResumeStream',
      {}
    );
  }

  async listByParty(party: string): Promise<t.StreamAgreement[]> {
    return this.ledger.queryContracts('StreamAgreement', (s: t.StreamAgreement) =>
      s.sender === party || s.receiver === party
    );
  }
}
```

```typescript
// wrapper/balance.ts
import { LedgerClient } from '../ledger/client';
import Decimal from 'decimal.js';

export class BalanceClient {
  constructor(private ledger: LedgerClient) {}

  async get(party: string, asset: string): Promise<{
    settled: string;
    realtime: string;
    lastSettled: string;
  }> {
    const tokens = await this.ledger.queryContracts(
      'StreamToken',
      (t: any) => t.owner === party && t.asset === asset
    );

    if (tokens.length === 0) {
      return { settled: '0', realtime: '0', lastSettled: new Date().toISOString() };
    }

    const token = tokens[0];
    const now = Date.now();
    const lastSettled = new Date(token.lastSettled).getTime();
    const elapsedSec = (now - lastSettled) / 1000;

    // realtime = balance + (flowRate * elapsed)
    // Keep arithmetic in Decimal space to preserve precision.
    const realtime = new Decimal(token.balance)
      .plus(new Decimal(token.flowRate).times(elapsedSec))
      .toFixed(18);

    return {
      settled: token.balance,
      realtime,
      lastSettled: token.lastSettled,
    };
  }

  // Simple polling for MVP (WebSocket added in v2)
  subscribe(party: string, asset: string, callback: (balance: any) => void): () => void {
    const interval = setInterval(async () => {
      const balance = await this.get(party, asset);
      callback(balance);
    }, 5000); // Poll every 5 seconds

    return () => clearInterval(interval);
  }
}
```

---

## Ledger Client Wrapper

```typescript
// ledger/client.ts
import { createClient, type paths } from '@daml/ledger';
import type { LedgerClient as LedgerClientType } from '@daml/ledger';

export class LedgerClient {
  public party: string;
  private client: LedgerClientType;

  constructor(config: {
    participantUrl: string;
    ledgerId: string;
    party: string;
    token: string;
  }) {
    this.party = config.party;
    this.client = createClient<paths>({
      baseUrl: config.participantUrl,
      token: config.token,
      ledgerId: config.ledgerId,
    });
  }

  async queryContracts<T>(
    templateId: string,
    filter: (contract: T) => boolean
  ): Promise<T[]> {
    const contracts = await this.client.query(
      templateId,
      {} // No filter - get all and filter client-side for MVP
    );
    return contracts.filter(filter);
  }

  async queryContract<T>(
    templateId: string,
    filter: (contract: T) => boolean
  ): Promise<T | null> {
    const contracts = await this.queryContracts(templateId, filter);
    return contracts[0] ?? null;
  }

  async createContract<T>(templateId: string, args: T): Promise<{
    contractId: string;
    data: T;
  }> {
    const result = await this.client.createAndWait({
      templateId,
      payload: args,
    });
    return {
      contractId: result.created[0].contractId,
      data: result.created[0].payload as T,
    };
  }

  async exercise<T>(
    templateId: string,
    contractId: string,
    choice: string,
    args: T
  ): Promise<any> {
    return this.client.exerciseAndWait({
      templateId,
      contractId,
      choice,
      argument: args,
    });
  }
}
```

---

## Usage Examples

### Basic Usage

```typescript
import { OpenFluidClient } from '@openfluid/sdk';

const client = new OpenFluidClient({
  participantUrl: 'https://participant.canton.example.com',
  ledgerId: 'canton',
  party: 'Alice::122012d3...',
  token: process.env.LEDGER_TOKEN!,
});

// Get stream
const stream = await client.streams.get('stream-001');
console.log(`Flow rate: ${stream.flowRate} tokens/sec`);

// Create stream
const newStream = await client.streams.create({
  receiver: 'Bob::122012d5...',
  flowRate: '0.001',  // tokens per second
  asset: 'USDC::issuer...',
  deposit: '14.4',     // 4 hours of flow at 0.001 tokens/sec
  senderTokenCid: 'token-cid-alice',
  receiverTokenCid: 'token-cid-bob',
});

// Cancel stream
await client.streams.cancel('stream-001');

// Get balance
const balance = await client.balance.get('Alice::...', 'USDC::issuer...');
console.log(`Realtime: ${balance.realtime}`);
```

### Real-time Updates (Polling for MVP)

```typescript
// Poll every 5 seconds
const unsubscribe = client.balance.subscribe(
  'Alice::...',
  'USDC::issuer...',
  (balance) => {
    console.log(`Balance: ${balance.realtime}`);
  }
);

// Stop after 1 minute
setTimeout(() => unsubscribe(), 60000);
```

---

## What to Generate

Run this to generate TypeScript types from your Daml contracts:

```bash
# In daml/ directory
dpm build
daml codegen ts -o ../sdk/src/generated
```

This generates:
- All template types
- All choice argument types
- All data types (enums, records, variants)

---

## MVP Scope (What to Build First)

| Component | Priority | Timeline |
|-----------|----------|----------|
| Generate types from Daml | P0 | 1 day |
| Ledger client wrapper | P0 | 1 day |
| StreamManager (CRUD) | P0 | 3 days |
| TokenManager (wrap/unwrap) | P1 | 2 days |
| BalanceClient (compute) | P1 | 2 days |
| PoolManager | P2 | 3 days |
| Error handling | P1 | 1 day |

**Total MVP: ~2 weeks**

---

## Production Migration (v2)

Once funded, migrate from Option C to Option A:

```
MVP (Option C)              Production (Option A)
──────────────              ────────────────────
Generated types        →    Manual types with full control
Basic wrappers         →    Full business logic
Polling for updates    →    WebSocket subscriptions
No retry logic         →    Exponential backoff
No caching             →    Intelligent caching
No error codes         →    Rich OpenFluidError
```

---

## Pros/Cons Summary

| Aspect | Current (Option C) | Production (Option A) |
|--------|-------------------|----------------------|
| Implementation time | Fast (1-2 weeks) | Slow (4-6 weeks) |
| Type safety | ✅ Full | ✅ Full |
| DX for non-Daml devs | ⚠️ Acceptable | ✅ Excellent |
| Maintenance | Low | High |
| Extensibility | Limited | Full |

---

*Generated: April 2026*
