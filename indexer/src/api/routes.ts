import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import type { BalanceService } from '../services/balance';
import type { QueryService } from '../services/query';
import type { SimpleCache } from '../services/cache';

const partySchema = z.string().regex(/^[A-Za-z0-9_:.-]+$/).max(200);
const assetSchema = z.string().min(1).max(200);
const streamIdSchema = z.string().min(1).max(200);
const poolIdSchema = z.string().min(1).max(200);

export function createRoutes(
  query: QueryService,
  balance: BalanceService,
  cache: SimpleCache<unknown>,
): Router {
  const router = Router();

  const wrap = (handler: RequestHandler): RequestHandler => {
    return (req: Request, res: Response, next: NextFunction) => {
      Promise.resolve(handler(req, res, next)).catch((err: unknown) => {
        console.error('Indexer route failed', err);
        if (!res.headersSent) {
          res.status(503).json({
            error: 'Indexer unavailable',
            details: err instanceof Error ? err.message : 'Unknown error',
          });
        }
      });
    };
  };

  router.get('/health', (_, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  router.get('/ready', (_, res) => {
    res.json({ status: 'ready' });
  });

  router.get('/streams/:streamId', wrap(async (req, res) => {
    const parsed = streamIdSchema.safeParse(req.params.streamId);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid stream ID' });
    }

    const cacheKey = `stream:${parsed.data}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const streams = await query.getStream(parsed.data);
    const contract = streams[0];
    if (!contract) {
      return res.status(404).json({ error: 'Stream not found' });
    }

    cache.set(cacheKey, contract.payload);
    res.json(contract.payload);
  }));

  router.get('/streams', wrap(async (req, res) => {
    const parsed = partySchema.safeParse(req.query.party);
    if (!parsed.success) {
      return res.status(400).json({ error: 'party query required' });
    }

    const cacheKey = `streams:${parsed.data}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const streams = await query.listStreamsForParty(parsed.data);
    const result = streams.map((stream) => stream.payload);
    cache.set(cacheKey, result);
    res.json(result);
  }));

  router.get('/balance/:party/:asset', wrap(async (req, res) => {
    const party = partySchema.safeParse(req.params.party);
    const asset = assetSchema.safeParse(req.params.asset);

    if (!party.success || !asset.success) {
      return res.status(400).json({ error: 'Invalid party or asset' });
    }

    const cacheKey = `balance:${party.data}:${asset.data}`;
    const cached = cache.get(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    const result = await balance.getBalance(party.data, asset.data);
    cache.set(cacheKey, result);
    res.json(result);
  }));

  router.get('/balance/:party', wrap(async (req, res) => {
    const parsed = partySchema.safeParse(req.params.party);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid party' });
    }

    const result = await balance.getAllBalances(parsed.data);
    res.json(result);
  }));

  router.get('/tokens/:owner', wrap(async (req, res) => {
    const parsed = partySchema.safeParse(req.params.owner);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid owner' });
    }

    const tokens = await query.listTokensForParty(parsed.data);
    res.json(tokens.map((token) => token.payload));
  }));

  router.get('/pools/:poolId', wrap(async (req, res) => {
    const parsed = poolIdSchema.safeParse(req.params.poolId);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid pool ID' });
    }

    const pools = await query.getPool(parsed.data);
    const pool = pools[0];
    if (!pool) {
      return res.status(404).json({ error: 'Pool not found' });
    }

    res.json(pool.payload);
  }));

  router.get('/pools/:poolId/members', wrap(async (req, res) => {
    const parsed = poolIdSchema.safeParse(req.params.poolId);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid pool ID' });
    }

    const members = await query.listPoolMembers(parsed.data);
    res.json(members.map((member) => member.payload));
  }));

  return router;
}
