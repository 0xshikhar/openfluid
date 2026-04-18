const test = require('node:test');
const assert = require('node:assert/strict');

const { PoolManager } = require('../dist/pool.js');

class FakeLedger {
  constructor() {
    this.calls = [];
    this.pool = {
      contractId: 'pool-1',
      payload: {
        poolId: 'pool-1',
        admin: 'Admin',
        operator: 'Admin',
        asset: 'USD',
        flowRate: '0.004000000000000000',
        totalUnits: '0.000000000000000000',
        status: 'StreamActive',
      },
    };
  }

  async query(templateId, query) {
    this.calls.push({ op: 'query', templateId, query });
    if (query.poolId === 'missing') return [];
    return [this.pool];
  }

  async createAndWait() {
    throw new Error('createAndWait should not be called for addMember');
  }

  async exerciseAndWait(templateId, contractId, choice, argument) {
    this.calls.push({ op: 'exercise', templateId, contractId, choice, argument });
    return {
      created: [
        {
          contractId: 'updated-pool-1',
          payload: this.pool.payload,
        },
        {
          contractId: 'membership-1',
          payload: {
            poolId: 'pool-1',
            poolAdmin: 'Admin',
            member: argument.newMember,
            units: argument.units,
            flowRate: '0.004000000000000000',
            claimedUpTo: '2026-04-12T00:00:00.000Z',
            tokenCid: argument.memberTokenCid,
          },
        },
      ],
    };
  }
}

test('addMember exercises the pool choice and returns the membership', async () => {
  const ledger = new FakeLedger();
  const manager = new PoolManager(ledger, 'Admin', 'Admin');

  const membership = await manager.addMember('pool-1', {
    memberParty: 'Member',
    units: '100',
    memberTokenCid: 'token-1',
  });

  assert.equal(membership.contractId, 'membership-1');
  assert.equal(membership.member, 'Member');
  assert.equal(ledger.calls[0].op, 'query');
  assert.equal(ledger.calls[1].op, 'exercise');
  assert.equal(ledger.calls[1].choice, 'AddMember');
  assert.equal(ledger.calls[1].contractId, 'pool-1');
});
