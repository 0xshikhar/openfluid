const test = require('node:test');
const assert = require('node:assert/strict');

const { OpenFluidClient } = require('../dist/client.js');

function makeResponse(body) {
  return {
    ok: true,
    status: 200,
    async json() {
      return body;
    },
    async text() {
      return JSON.stringify(body);
    },
  };
}

test('BalanceClient computes realtime balances from the latest token snapshot', async () => {
  const originalFetch = global.fetch;
  const originalNow = Date.now;

  global.fetch = async (url) => {
    if (String(url).endsWith('/v2/state/ledger-end')) {
      return makeResponse({ offset: 99 });
    }

    if (String(url).endsWith('/v2/state/active-contracts')) {
      return makeResponse([
        {
          contractEntry: {
            JsActiveContract: {
              createdEvent: {
                contractId: 'token-1',
                createArgument: {
                  issuer: 'Alice',
                  owner: 'Alice',
                  asset: 'USDC',
                  flowRate: '0.000138888888888889',
                  lastSettled: '2026-04-12T00:00:00.000Z',
                  balance: '1.000000000000000000',
                  observers: [],
                },
              },
            },
          },
        },
      ]);
    }

    throw new Error(`Unexpected request: ${url}`);
  };

  Date.now = () => new Date('2026-04-12T01:00:00.000Z').getTime();

  try {
    const client = new OpenFluidClient({
      participantUrl: 'http://participant.test',
      party: 'Alice',
      token: 'secret-token',
    });

    const balance = await client.balance.get('Alice', 'USDC');
    assert.equal(balance.settled, '1.000000000000000000');
    assert.equal(balance.realtime.startsWith('1.500000000000000'), true);
    assert.equal(balance.lastSettled, '2026-04-12T00:00:00.000Z');
  } finally {
    global.fetch = originalFetch;
    Date.now = originalNow;
  }
});

test('BalanceClient returns zero snapshots when no token exists', async () => {
  const originalFetch = global.fetch;

  global.fetch = async (url) => {
    if (String(url).endsWith('/v2/state/ledger-end')) {
      return makeResponse({ offset: 99 });
    }

    if (String(url).endsWith('/v2/state/active-contracts')) {
      return makeResponse([]);
    }

    throw new Error(`Unexpected request: ${url}`);
  };

  try {
    const client = new OpenFluidClient({
      participantUrl: 'http://participant.test',
      party: 'Alice',
      token: 'secret-token',
    });

    const balance = await client.balance.get('Alice', 'USDC');
    assert.equal(balance.settled, '0.000000000000000000');
    assert.equal(balance.realtime, '0.000000000000000000');
  } finally {
    global.fetch = originalFetch;
  }
});
