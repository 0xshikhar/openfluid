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
        asset: 'USDC',
        flowRate: '0.004000000000000000',
        totalUnits: '100.000000000000000000',
        status: 'StreamActive',
      },
    };
    this.membership = {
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
    };
  }

  async query(templateId, query) {
    this.calls.push({ op: 'query', templateId, query });
    if (templateId === '#openfluid:OpenFluid.DistributionPool:DistributionPool') {
      return query.poolId === 'missing' ? [] : [this.pool];
    }
    if (templateId === '#openfluid:OpenFluid.DistributionPool:PoolMembership') {
      if (query.poolId === 'pool-1' && (!query.member || query.member === 'Member')) {
        return [this.membership];
      }
      return [];
    }
    return [];
  }

  async createAndWait() {
    throw new Error('createAndWait should not be called in these tests');
  }

  async exerciseAndWait(templateId, contractId, choice, argument) {
    this.calls.push({ op: 'exercise', templateId, contractId, choice, argument });
    if (choice === 'UpdatePoolFlowRate') {
      return { created: [{ contractId: 'updated-pool-1', payload: { ...this.pool.payload, flowRate: argument.newFlowRate } }] };
    }
    if (choice === 'ClaimAccrued') {
      return { created: [{ contractId: 'membership-updated-1', payload: { ...this.membership.payload, claimedUpTo: '2026-04-12T01:00:00.000Z' } }] };
    }
    if (choice === 'TransferMembership') {
      return { created: [{ contractId: 'membership-transferred-1', payload: { ...this.membership.payload, member: argument.newMember } }] };
    }
    if (choice === 'ClosePool') {
      return { created: [{ contractId: 'closed-pool-1', payload: { ...this.pool.payload, status: 'StreamCompleted', flowRate: '0.000000000000000000' } }] };
    }
    throw new Error(`Unexpected choice: ${choice}`);
  }
}

test('PoolManager covers payroll actions used by the demo', async () => {
  const ledger = new FakeLedger();
  const manager = new PoolManager(ledger, 'Member', 'Admin');
  const originalNow = Date.now;
  Date.now = () => new Date('2026-04-12T01:00:00.000Z').getTime();

  try {
    const updatedPool = await manager.updateFlowRate('pool-1', '0.005');
    assert.equal(updatedPool.contractId, 'updated-pool-1');
    assert.equal(updatedPool.flowRate, '0.005000000000000000');

    const claim = await manager.claimAccrued('pool-1');
    assert.equal(claim, '0.014400000000000000');

    const transferred = await manager.transferMembership('pool-1', 'Member', 'NewMember');
    assert.equal(transferred.contractId, 'membership-transferred-1');
    assert.equal(transferred.member, 'NewMember');

    const closed = await manager.close('pool-1');
    assert.equal(closed.contractId, 'closed-pool-1');
    assert.equal(closed.status, 'StreamCompleted');

    assert.equal(ledger.calls.some((call) => call.choice === 'UpdatePoolFlowRate'), true);
    assert.equal(ledger.calls.some((call) => call.choice === 'ClaimAccrued'), true);
    assert.equal(ledger.calls.some((call) => call.choice === 'TransferMembership'), true);
    assert.equal(ledger.calls.some((call) => call.choice === 'ClosePool'), true);
  } finally {
    Date.now = originalNow;
  }
});
