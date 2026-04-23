const test = require('node:test');
const assert = require('node:assert/strict');

const { QueryService } = require('../dist/services/query.js');
const { BalanceService } = require('../dist/services/balance.js');

class FakeLedger {
  constructor() {
    this.calls = [];
  }

  async query(templateId, query) {
    this.calls.push({ templateId, query });

    if (templateId === '#openfluid:OpenFluid.StreamAgreement:StreamAgreement') {
      return [
        {
          contractId: 'stream-1',
          payload: {
            streamId: 'stream-1',
            sender: 'Alice',
            receiver: 'Payroll',
            operator: 'Payroll',
            asset: 'USDC',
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
        },
      ];
    }

    if (templateId === '#openfluid:OpenFluid.StreamToken:StreamToken') {
      if (query.owner === 'Alice' && query.asset === 'USDC') {
        return [
          {
            contractId: 'token-1',
            payload: {
              issuer: 'Alice',
              owner: 'Alice',
              asset: 'USDC',
              flowRate: '0.001000000000000000',
              lastSettled: '2026-04-12T00:00:00.000Z',
              balance: '1.000000000000000000',
              observers: [],
            },
          },
        ];
      }
      if (query.owner === 'Alice' && query.asset === 'EUR') {
        return [
          {
            contractId: 'token-2',
            payload: {
              issuer: 'Alice',
              owner: 'Alice',
              asset: 'EUR',
              flowRate: '0.000500000000000000',
              lastSettled: '2026-04-12T00:00:00.000Z',
              balance: '2.000000000000000000',
              observers: [],
            },
          },
        ];
      }
      if (query.owner === 'Alice' && !query.asset) {
        return [
          {
            contractId: 'token-1',
            payload: {
              issuer: 'Alice',
              owner: 'Alice',
              asset: 'USDC',
              flowRate: '0.001000000000000000',
              lastSettled: '2026-04-12T00:00:00.000Z',
              balance: '1.000000000000000000',
              observers: [],
            },
          },
          {
            contractId: 'token-2',
            payload: {
              issuer: 'Alice',
              owner: 'Alice',
              asset: 'EUR',
              flowRate: '0.000500000000000000',
              lastSettled: '2026-04-12T00:00:00.000Z',
              balance: '2.000000000000000000',
              observers: [],
            },
          },
        ];
      }
    }

    if (templateId === '#openfluid:OpenFluid.DistributionPool:DistributionPool') {
      return [
        {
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
        },
      ];
    }

    if (templateId === '#openfluid:OpenFluid.DistributionPool:PoolMembership') {
      return [
        {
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
        },
      ];
    }

    return [];
  }
}

test('QueryService and BalanceService expose the pool and balance views needed by payroll', async () => {
  const ledger = new FakeLedger();
  const query = new QueryService(ledger, 'Payroll');
  const balance = new BalanceService(query);

  const streams = await query.listStreamsForParty('Alice');
  assert.equal(streams.length, 1);
  assert.equal(streams[0].payload.sender, 'Alice');

  const pool = await query.getPool('pool-1');
  assert.equal(pool.length, 1);
  assert.equal(pool[0].payload.poolId, 'pool-1');

  const members = await query.listPoolMembers('pool-1');
  assert.equal(members.length, 1);
  assert.equal(members[0].payload.member, 'Member');

  const singleBalance = await balance.getBalance('Alice', 'USDC');
  assert.equal(singleBalance.settled, '1.000000000000000000');
  assert.equal(singleBalance.flowRate, '0.001000000000000000');

  const allBalances = await balance.getAllBalances('Alice');
  assert.equal(allBalances.USDC.settled, '1.000000000000000000');
  assert.equal(allBalances.EUR.settled, '2.000000000000000000');

  const tokenCalls = ledger.calls.filter((call) => call.templateId === '#openfluid:OpenFluid.StreamToken:StreamToken');
  assert.equal(tokenCalls.length >= 3, true);
});
