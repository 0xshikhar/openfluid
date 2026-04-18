const test = require('node:test');
const assert = require('node:assert/strict');

const { OpenFluidClient } = require('../dist/client.js');

function makeResponse(body, ok = true, status = 200) {
  return {
    ok,
    status,
    async json() {
      return body;
    },
    async text() {
      return typeof body === 'string' ? body : JSON.stringify(body);
    },
  };
}

test('OpenFluidClient forwards query and fetch calls with ledger headers', async () => {
  const originalFetch = global.fetch;
  const calls = [];

  global.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith('/v2/state/ledger-end')) {
      return makeResponse({ offset: 42 });
    }
    if (String(url).endsWith('/v2/state/active-contracts')) {
      return makeResponse([
        {
          contractEntry: {
            JsActiveContract: {
              createdEvent: {
                contractId: 'stream-1',
                createArgument: { streamId: 'demo' },
              },
            },
          },
        },
      ]);
    }
    if (String(url).endsWith('/v2/contracts/contract-by-id')) {
      return makeResponse({
        createdEvent: {
          contractId: 'cid-1',
          templateId: '#openfluid:OpenFluid.StreamAgreement:StreamAgreement',
          createArgument: { streamId: 'demo' },
        },
      });
    }
    throw new Error(`Unexpected request: ${url}`);
  };

  try {
    const client = new OpenFluidClient({
      participantUrl: 'http://participant.test',
      party: 'Alice',
      token: 'secret-token',
    });

    const query = await client.query('#openfluid:OpenFluid.StreamAgreement:StreamAgreement', { streamId: 'demo' });
    assert.equal(query.length, 1);
    assert.equal(query[0].payload.streamId, 'demo');

    const fetched = await client.fetch('cid-1');
    assert.equal(fetched.contractId, 'cid-1');

    assert.equal(calls.length, 3);
    assert.equal(calls[0].url, 'http://participant.test/v2/state/ledger-end');
    assert.equal(calls[1].url, 'http://participant.test/v2/state/active-contracts');
    assert.equal(calls[2].url, 'http://participant.test/v2/contracts/contract-by-id');
    assert.equal(calls[0].init.method, 'GET');
    assert.equal(calls[1].init.method, 'POST');
    assert.equal(calls[0].init.headers.Authorization, 'Bearer secret-token');
    assert.equal(calls[0].init.body, undefined);
    assert.deepEqual(JSON.parse(calls[1].init.body), {
      filter: {
        filtersByParty: {
          Alice: {
            inclusive: {
              templateFilters: [
                {
                  templateId: '#openfluid:OpenFluid.StreamAgreement:StreamAgreement',
                  includeCreatedEventBlob: false,
                },
              ],
            },
          },
        },
      },
      activeAtOffset: 42,
      verbose: false,
    });
    assert.deepEqual(JSON.parse(calls[2].init.body), {
      contractId: 'cid-1',
      queryingParties: ['Alice'],
    });
  } finally {
    global.fetch = originalFetch;
  }
});
