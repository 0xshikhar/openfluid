# OpenFluid — Indexer Design (Option B: Canton Built-in MVP)

> This document defines the MVP API layer using Option B — leveraging Canton's built-in JdbcIndexer for fastest MVP development. The later custom indexer lives in `docs/production/INDEXER_DESIGN_prod.md`.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    CANTON NETWORK                               │
│                                                                    │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐    │
│  │ Participant  │────▶│  JdbcIndexer │────▶│ PostgreSQL   │    │
│  │   Node       │     │  (Built-in)  │     │ (Canton DB)  │    │
│  └──────────────┘     └──────────────┘     └──────────────┘    │
│         │                                             │          │
│         │ Ledger API                                  │          │
│         ▼                                             │          │
│  ┌──────────────┐                                    │          │
│  │  JSON API    │◀────────────────────────────────────┘          │
│  │  (REST)      │                                               │
│  └──────────────┘                                               │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                 OPENFLUID API LAYER (MVP)                       │
│                                                                    │
│  ┌─────────────────────────────────────────────────────────┐     │
│  │              Query Service                               │     │
│  │  - queryStreams()    → Query Canton directly            │     │
│  │  - queryBalance()    → Compute on-demand                 │     │
│  │  - queryTokens()     → Fetch StreamTokens                │     │
│  │  - queryPools()      → Fetch DistributionPools           │     │
│  └─────────────────────────────────────────────────────────┘     │
│                              │                                   │
│              ┌───────────────┴───────────────┐                  │
│              ▼                               ▼                  │
│  ┌─────────────────────────┐     ┌─────────────────────────┐   │
│  │       REST API           │     │   Simple Cache          │   │
│  │   /streams/:id           │     │   (in-memory)           │   │
│  │   /balance/:party        │     │   TTL: 5s               │   │
│  │   /tokens/:owner         │     │                         │   │
│  │   /health               │     │                         │   │
│  └─────────────────────────┘     └─────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

---

## Key Difference from Option A

| Aspect | Option A (Custom) | Option B (MVP) |
|--------|-------------------|----------------|
| **Event processing** | Build from scratch | Use Canton directly |
| **Database** | Custom Prisma schema | Canton PostgreSQL |
| **Flow rate history** | Full history tables | Query on-demand |
| **Real-time** | WebSocket | Polling (5s) |
| **Implementation** | 4-6 weeks | 1-2 weeks |
| **Maintenance** | High | Low |

---

## Directory Structure

```
indexer/
├── src/
│   ├── api/
│   │   ├── routes.ts        # REST API endpoints
│   │   └── middleware.ts    # Auth, rate limiting
│   │
│   ├── services/
│   │   ├── query.ts         # Query Canton directly
│   │   ├── balance.ts       # Balance computation
│   │   └── cache.ts         # Simple in-memory cache
│   │
│   ├── canton/
│   │   ├── client.ts        # Canton Ledger API client
│   │   └── queries.ts       # Query helpers
│   │
│   └── index.ts             # Express app
│
├── package.json
└── tsconfig.json
```

---

## Canton Client Wrapper

```typescript
// src/canton/client.ts
import { createClient, type paths } from '@daml/ledger';

export interface CantonConfig {
  participantUrl: string;  // e.g., 'http://localhost:10021'
  ledgerId: string;        // e.g., 'canton'
  party: string;           // Operator party
  token: string;           // JWT token
}

export class CantonClient {
  private client: ReturnType<typeof createClient<paths>>;

  constructor(config: CantonConfig) {
    this.client = createClient<paths>({
      baseUrl: config.participantUrl,
      token: config.token,
      ledgerId: config.ledgerId,
    });
  }

  // Query all contracts of a template
  async query<T>(
    templateId: string,
    filter?: Record<string, any>
  ): Promise<Array<{ contractId: string; payload: T }>> {
    // Use Canton JSON API
    const result = await this.client.query(templateId, filter ?? {});
    return result;
  }

  // Query a single contract by key
  async queryContractByKey<T>(
    templateId: string,
    key: any
  ): Promise<{ contractId: string; payload: T } | null> {
    const result = await this.client.query(
      templateId,
      { key } as any
    );
    return result[0] ?? null;
  }

  // Query by contract ID
  async fetchContract<T>(contractId: string): Promise<T | null> {
    try {
      const result = await this.client.fetch(contractId);
      return result.payload as T;
    } catch {
      return null;
    }
  }

  // Exercise a choice
  async exercise<T>(
    templateId: string,
    contractId: string,
    choice: string,
    argument: T
  ): Promise<any> {
    return this.client.exerciseAndWait({
      templateId,
      contractId,
      choice,
      argument,
    });
  }

  // Create a contract
  async create<T>(
    templateId: string,
    payload: T
  ): Promise<{ contractId: string }> {
    const result = await this.client.createAndWait({
      templateId,
      payload,
    });
    return { contractId: result.created[0].contractId };
  }
}
```

---

## Query Service

```typescript
// src/services/query.ts
import { CantonClient } from '../canton/client';

// Template IDs - set from environment
const TEMPLATE_IDS = {
  StreamAgreement: process.env.TPL_STREAM_AGREEMENT!,
  StreamToken: process.env.TPL_STREAM_TOKEN!,
  DistributionPool: process.env.TPL_DISTRIBUTION_POOL!,
  PoolMembership: process.env.TPL_POOL_MEMBERSHIP!,
};

export class QueryService {
  constructor(private canton: CantonClient) {}

  // Get a stream by ID
  async getStream(streamId: string) {
    return this.canton.query(
      TEMPLATE_IDS.StreamAgreement,
      { streamId }
    );
  }

  // List streams for a party (as sender or receiver)
  async listStreamsForParty(party: string) {
    const all = await this.canton.query(TEMPLATE_IDS.StreamAgreement);
    return all.filter((c: any) => 
      c.payload.sender === party || c.payload.receiver === party
    );
  }

  // Get stream token for a party and asset
  async getStreamToken(owner: string, asset: string) {
    const tokens = await this.canton.query(
      TEMPLATE_IDS.StreamToken,
      { owner, asset }
    );
    return tokens[0] ?? null;
  }

  // Get all StreamTokens for a party
  async listTokensForParty(owner: string) {
    return this.canton.query(
      TEMPLATE_IDS.StreamToken,
      { owner }
    );
  }

  // Get distribution pool
  async getPool(poolId: string) {
    return this.canton.query(
      TEMPLATE_IDS.DistributionPool,
      { poolId }
    );
  }

  // List pool members
  async listPoolMembers(poolId: string) {
    const members = await this.canton.query(TEMPLATE_IDS.PoolMembership);
    return members.filter((m: any) => m.payload.poolId === poolId);
  }
}
```

---

## Balance Computation Service

```typescript
// src/services/balance.ts
import { QueryService } from './query';
import Decimal from 'decimal.js';

export interface Balance {
  settled: string;
  realtime: string;
  flowRate: string;
  lastSettled: string;
}

export class BalanceService {
  constructor(private query: QueryService) {}

  async getBalance(party: string, asset: string): Promise<Balance> {
    const token = await this.query.getStreamToken(party, asset);

    if (!token) {
      return {
        settled: '0',
        realtime: '0',
        flowRate: '0',
        lastSettled: new Date().toISOString(),
      };
    }

    const { payload } = token;
    const lastSettledMs = new Date(payload.lastSettled).getTime();
    const nowMs = Date.now();
    const elapsedSec = (nowMs - lastSettledMs) / 1000;

    // realtime = settled + (flowRate * elapsed)
    const settled = payload.balance;
    const flowRate = payload.flowRate;
    const realtime = new Decimal(settled)
      .plus(new Decimal(flowRate).times(elapsedSec))
      .toFixed(18);

    return {
      settled,
      realtime,
      flowRate,
      lastSettled: payload.lastSettled,
    };
  }

  // Get all balances for a party (across all assets)
  async getAllBalances(party: string) {
    const tokens = await this.query.listTokensForParty(party);
    
    const balances: Record<string, Balance> = {};
    
    for (const token of tokens) {
      const asset = token.payload.asset;
      balances[asset] = await this.getBalance(party, asset);
    }

    return balances;
  }
}
```

---

## Simple Cache (Optional for MVP)

```typescript
// src/services/cache.ts
export class SimpleCache<T> {
  private cache = new Map<string, { value: T; expires: number }>();
  private ttlMs: number;

  constructor(ttlSeconds: number = 5) {
    this.ttlMs = ttlSeconds * 1000;
  }

  get(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    
    if (Date.now() > entry.expires) {
      this.cache.delete(key);
      return null;
    }
    
    return entry.value;
  }

  set(key: string, value: T): void {
    this.cache.set(key, {
      value,
      expires: Date.now() + this.ttlMs,
    });
  }

  invalidate(pattern?: string): void {
    if (!pattern) {
      this.cache.clear();
      return;
    }
    for (const key of this.cache.keys()) {
      if (key.match(pattern)) {
        this.cache.delete(key);
      }
    }
  }
}
```

---

## REST API Routes

```typescript
// src/api/routes.ts
import { Router } from 'express';
import { QueryService } from '../services/query';
import { BalanceService } from '../services/balance';
import { SimpleCache } from '../services/cache';

export function createRoutes(
  query: QueryService,
  balance: BalanceService,
  cache: SimpleCache<any>
): Router {
  const router = Router();

  // Health check
  router.get('/health', (_, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  // Get stream by ID
  router.get('/streams/:streamId', async (req, res) => {
    const cacheKey = `stream:${req.params.streamId}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.json(cached);

    const streams = await query.getStream(req.params.streamId);
    if (streams.length === 0) {
      return res.status(404).json({ error: 'Stream not found' });
    }
    
    const result = streams[0].payload;
    cache.set(cacheKey, result);
    res.json(result);
  });

  // List streams for party
  router.get('/streams', async (req, res) => {
    const party = req.query.party as string;
    if (!party) {
      return res.status(400).json({ error: 'party query required' });
    }

    const cacheKey = `streams:${party}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.json(cached);

    const streams = await query.listStreamsForParty(party);
    const result = streams.map((s: any) => s.payload);
    cache.set(cacheKey, result);
    res.json(result);
  });

  // Get balance
  router.get('/balance/:party/:asset', async (req, res) => {
    const { party, asset } = req.params;
    const cacheKey = `balance:${party}:${asset}`;
    const cached = cache.get(cacheKey);
    if (cached) return res.json(cached);

    const balance = await balance.getBalance(party, asset);
    cache.set(cacheKey, balance);
    res.json(balance);
  });

  // Get all balances for party
  router.get('/balance/:party', async (req, res) => {
    const party = req.params.party;
    const balances = await balance.getAllBalances(party);
    res.json(balances);
  });

  // Get stream tokens for party
  router.get('/tokens/:owner', async (req, res) => {
    const tokens = await query.listTokensForParty(req.params.owner);
    res.json(tokens.map((t: any) => t.payload));
  });

  // Get distribution pool
  router.get('/pools/:poolId', async (req, res) => {
    const pools = await query.getPool(req.params.poolId);
    if (pools.length === 0) {
      return res.status(404).json({ error: 'Pool not found' });
    }
    res.json(pools[0].payload);
  });

  // List pool members
  router.get('/pools/:poolId/members', async (req, res) => {
    const members = await query.listPoolMembers(req.params.poolId);
    res.json(members.map((m: any) => m.payload));
  });

  return router;
}
```

---

## Main Entry Point

```typescript
// src/index.ts
import express from 'express';
import { CantonClient } from './canton/client';
import { QueryService } from './services/query';
import { BalanceService } from './services/balance';
import { SimpleCache } from './services/cache';
import { createRoutes } from './api/routes';

const app = express();
app.use(express.json());

// Configuration
const config = {
  participantUrl: process.env.CANTON_JSON_API_URL ?? process.env.CANTON_PARTICIPANT_URL!,
  ledgerId: process.env.CANTON_LEDGER_ID!,
  party: process.env.OPENFLUID_OPERATOR_PARTY!,
  token: process.env.CANTON_LEDGER_TOKEN!,
};

// Initialize services
const canton = new CantonClient(config);
const query = new QueryService(canton);
const balance = new BalanceService(query);
const cache = new SimpleCache(5); // 5 second TTL

// Add routes
app.use(createRoutes(query, balance, cache));

// Start server
const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`OpenFluid API running on port ${port}`);
  console.log(`Canton: ${config.participantUrl}`);
});
```

---

## Environment Variables

```bash
# .env
CANTON_JSON_API_URL=http://localhost:10021
CANTON_PARTICIPANT_URL=http://localhost:10021
CANTON_LEDGER_ID=canton
CANTON_LEDGER_TOKEN=eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...
OPENFLUID_OPERATOR_PARTY=OpenFluidOperator::122012d3...

# Template IDs (from daml codegen)
TPL_STREAM_AGREEMENT=Agreements:StreamAgreement
TPL_STREAM_TOKEN=Tokens:StreamToken
TPL_DISTRIBUTION_POOL=Pools:DistributionPool
TPL_POOL_MEMBERSHIP=Pools:PoolMembership
```

---

## What to Skip for MVP

| Feature | Skip? | Add Later |
|---------|-------|-----------|
| Flow rate history tables | ✅ Yes | v2 |
| WebSocket real-time | ✅ Yes (polling OK) | v1 |
| Offset checkpoint | ✅ Yes | v2 |
| Graceful shutdown | ✅ Yes | v2 |
| Complex aggregations | ✅ Yes | v2 |
| PostgreSQL persistence | ✅ Yes (use Canton DB) | v2 |
| JWT auth on API | ✅ Yes (internal) | v2 |
| Rate limiting | ✅ Yes | v2 |

---

## MVP Scope

| Component | Priority | Timeline |
|-----------|----------|----------|
| Canton client wrapper | P0 | 1 day |
| Query service | P0 | 2 days |
| Balance computation | P0 | 1 day |
| REST API endpoints | P0 | 2 days |
| Simple cache | P1 | 1 day |
| Error handling | P1 | 1 day |

**Total MVP: ~1-2 weeks**

---

## Pros/Cons Summary

| Aspect | Option B (MVP) | Option A (Full) |
|--------|----------------|-----------------|
| Implementation time | 1-2 weeks | 4-6 weeks |
| Code complexity | Low | High |
| Dependencies | Minimal | Custom indexer, Prisma |
| Operational | Easy | Complex |
| Data freshness | On-demand | Real-time |
| Query flexibility | Limited (Canton queries) | Full control |

---

## Production Migration (v2)

Once grant is acquired, migrate to full indexer:

```
Option B (MVP)              Option A (Production)
──────────────              ────────────────────
Query Canton directly    →   Continuous event stream
Polling (5s)              →   WebSocket
No persistence            →   PostgreSQL + Prisma
No history tracking       →   FlowRateHistory tables
Simple cache              →   Redis cluster
```

---

## Comparison with Later Production Track

The production track in `docs/production/INDEXER_DESIGN_prod.md` describes Option A (custom indexer). This document describes Option B (MVP using Canton's built-in indexer).

| This Document | vs | Current Docs |
|---------------|----|---------------|
| Option B | | Option A |
| 1-2 weeks | | 4-6 weeks |
| Query Canton directly | | Custom event processor |
| No Prisma schema | | Full Prisma schema |
| Polling for updates | | WebSocket |

---

*Generated: April 2026*
