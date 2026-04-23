const test = require('node:test');
const assert = require('node:assert/strict');

const { createRoutes } = require('../dist/api/routes.js');
const { SimpleCache } = require('../dist/services/cache.js');

class FakeQuery {
  constructor() {
    this.calls = [];
  }

  async getStream(streamId) {
    this.calls.push(['getStream', streamId]);
    return [{
      contractId: 'stream-1',
      payload: {
        streamId,
        sender: 'Sender',
        receiver: 'Receiver',
        operator: 'Operator',
        asset: 'USD',
        flowRate: '0.001000000000000000',
        startTime: '2026-04-12T00:00:00.000Z',
        endTime: null,
        deposit: '14.400000000000000000',
        status: 'StreamActive',
        complianceRef: null,
        senderTokenCid: 'token-s',
        receiverTokenCid: 'token-r',
        pausedAt: null,
      },
    }];
  }

  async listStreamsForParty(party) {
    this.calls.push(['listStreamsForParty', party]);
    return [];
  }

  async getStreamToken() {
    return null;
  }

  async listTokensForParty() {
    return [];
  }

  async getPool() {
    return [{
      contractId: 'pool-1',
      payload: {
        poolId: 'pool-1',
        admin: 'Admin',
        operator: 'Admin',
        asset: 'USDC',
        flowRate: '0.004000000000000000',
        totalUnits: '100.000000000000000000',
        status: 'StreamActive',
      },
    }];
  }

  async listPoolMembers() {
    return [{
      contractId: 'membership-1',
      payload: {
        poolId: 'pool-1',
        poolAdmin: 'Admin',
        member: 'Member',
        units: '10.000000000000000000',
        flowRate: '0.000004000000000000',
        claimedUpTo: '2026-04-12T00:00:00.000Z',
        tokenCid: 'token-1',
      },
    }];
  }
}

class FakeBalance {
  constructor() {
    this.calls = [];
  }

  async getBalance(party, asset) {
    this.calls.push(['getBalance', party, asset]);
    return {
      settled: '1.000000000000000000',
      realtime: '1.500000000000000000',
      flowRate: '0.001000000000000000',
      lastSettled: '2026-04-12T00:00:00.000Z',
    };
  }

  async getAllBalances(party) {
    this.calls.push(['getAllBalances', party]);
    return {
      USD: {
        settled: '1.000000000000000000',
        realtime: '1.500000000000000000',
        flowRate: '0.001000000000000000',
        lastSettled: '2026-04-12T00:00:00.000Z',
      },
    };
  }
}

function invokeRoute(route, req) {
  const res = {
    statusCode: 200,
    payload: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.payload = body;
      return this;
    },
  };

  return Promise.resolve(route(req, res)).then(() => res);
}

function findRoute(router, method, path) {
  const layer = router.stack.find((entry) => entry.route && entry.route.path === path && entry.route.methods[method]);
  if (!layer) {
    throw new Error(`Route not found: ${method.toUpperCase()} ${path}`);
  }

  return layer.route.stack[0].handle;
}

test('health and stream routes respond through the router', async () => {
  const query = new FakeQuery();
  const balance = new FakeBalance();
  const cache = SimpleCache.seconds(30);
  const router = createRoutes(query, balance, cache);

  const health = await invokeRoute(findRoute(router, 'get', '/health'), { params: {}, query: {} });
  assert.equal(health.statusCode, 200);
  assert.equal(health.payload.status, 'ok');

  const ready = await invokeRoute(findRoute(router, 'get', '/ready'), { params: {}, query: {} });
  assert.equal(ready.statusCode, 200);
  assert.equal(ready.payload.status, 'ready');

  const stream = await invokeRoute(findRoute(router, 'get', '/streams/:streamId'), {
    params: { streamId: 'demo-stream' },
    query: {},
  });
  assert.equal(stream.statusCode, 200);
  assert.equal(stream.payload.streamId, 'demo-stream');

  const cached = await invokeRoute(findRoute(router, 'get', '/streams/:streamId'), {
    params: { streamId: 'demo-stream' },
    query: {},
  });
  assert.equal(cached.statusCode, 200);
  assert.equal(query.calls.filter(([name]) => name === 'getStream').length, 1);

  const bal = await invokeRoute(findRoute(router, 'get', '/balance/:party/:asset'), {
    params: { party: 'Sender', asset: 'USD' },
    query: {},
  });
  assert.equal(bal.statusCode, 200);
  assert.equal(bal.payload.settled, '1.000000000000000000');

  const pool = await invokeRoute(findRoute(router, 'get', '/pools/:poolId'), {
    params: { poolId: 'pool-1' },
    query: {},
  });
  assert.equal(pool.statusCode, 200);
  assert.equal(pool.payload.poolId, 'pool-1');

  const members = await invokeRoute(findRoute(router, 'get', '/pools/:poolId/members'), {
    params: { poolId: 'pool-1' },
    query: {},
  });
  assert.equal(members.statusCode, 200);
  assert.equal(members.payload[0].member, 'Member');
});

test('streams route returns 503 instead of crashing when Canton is unavailable', async () => {
  class FailingQuery extends FakeQuery {
    async listStreamsForParty(party) {
      this.calls.push(['listStreamsForParty', party]);
      throw new Error('connect ECONNREFUSED 127.0.0.1:7575');
    }
  }

  const query = new FailingQuery();
  const balance = new FakeBalance();
  const cache = SimpleCache.seconds(30);
  const router = createRoutes(query, balance, cache);

  const response = await invokeRoute(findRoute(router, 'get', '/streams'), {
    params: {},
    query: { party: 'Alice' },
  });

  assert.equal(response.statusCode, 503);
  assert.equal(response.payload.error, 'Indexer unavailable');
});
