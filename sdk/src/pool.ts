import Decimal from 'decimal.js';
import { createHash } from 'crypto';
import type { LedgerClient } from './ledger/client';
import type { AddMemberParams, CreatePoolParams, DistributionPool, PoolMembership } from './types';

const POOL_TEMPLATE_ID = '#openfluid:OpenFluid.DistributionPool:DistributionPool';
const MEMBERSHIP_TEMPLATE_ID = '#openfluid:OpenFluid.DistributionPool:PoolMembership';

export class PoolManager {
  constructor(private readonly ledger: LedgerClient, private readonly party: string, private readonly operatorParty: string) {}

  async create(params: CreatePoolParams): Promise<DistributionPool & { contractId: string }> {
    const created = await this.ledger.createAndWait<DistributionPool>(POOL_TEMPLATE_ID, {
      poolId: params.poolId ?? this.generatePoolId(params.asset, params.flowRatePerSecond),
      admin: this.party,
      operator: this.operatorParty,
      asset: params.asset,
      flowRate: params.flowRatePerSecond,
      totalUnits: '0.000000000000000000',
      status: 'StreamActive',
    }, [this.party]);

    const pool = created.created[0]?.payload;
    if (!pool) {
      throw new Error('Failed to create DistributionPool');
    }

    return { ...pool, contractId: created.created[0]!.contractId };
  }

  async addMember(poolId: string, params: AddMemberParams): Promise<PoolMembership & { contractId: string }> {
    const pool = await this.get(poolId);
    if (!pool?.contractId) {
      throw new Error('Pool not found');
    }

    const result = await this.ledger.exerciseAndWait<
      { newMember: string; units: string; memberTokenCid: string },
      PoolMembership
    >(POOL_TEMPLATE_ID, pool.contractId, 'AddMember', {
      newMember: params.memberParty,
      units: new Decimal(params.units).toFixed(18),
      memberTokenCid: params.memberTokenCid,
    }, [this.party]);

    const membership = result.created.find((contract) => contract.payload.member === params.memberParty);
    if (!membership) {
      throw new Error('Failed to create PoolMembership');
    }

    return { ...membership.payload, contractId: membership.contractId };
  }

  async removeMember(poolId: string, memberParty: string): Promise<void> {
    const pool = await this.get(poolId);
    if (!pool?.contractId) {
      throw new Error('Pool not found');
    }

    const membership = await this.getMembership(poolId, memberParty);
    if (!membership?.contractId) {
      throw new Error('Pool member not found');
    }

    await this.ledger.exerciseAndWait<{ memberCid: string }, unknown>(
      POOL_TEMPLATE_ID,
      pool.contractId,
      'RemoveMember',
      { memberCid: membership.contractId },
      [this.party],
    );
  }

  async updateFlowRate(poolId: string, newFlowRate: string): Promise<(DistributionPool & { contractId: string }) | null> {
    const pool = await this.get(poolId);
    if (!pool?.contractId) {
      throw new Error('Pool not found');
    }

    const result = await this.ledger.exerciseAndWait<{ newFlowRate: string }, DistributionPool>(
      POOL_TEMPLATE_ID,
      pool.contractId,
      'UpdatePoolFlowRate',
      { newFlowRate: new Decimal(newFlowRate).toFixed(18) },
      [this.party],
    );
    const created = result.created[0];
    return created ? { ...created.payload, contractId: created.contractId } : null;
  }

  async claimAccrued(poolId: string): Promise<string> {
    const membership = await this.getMembership(poolId, this.party);
    if (!membership?.contractId) {
      throw new Error('Pool member not found');
    }

    const accrued = await this.getMemberAccrued(poolId, this.party);

    const result = await this.ledger.exerciseAndWait<{}, PoolMembership>(
      MEMBERSHIP_TEMPLATE_ID,
      membership.contractId,
      'ClaimAccrued',
      {},
      [this.party],
    );
    void result;
    return accrued;
  }

  async close(poolId: string): Promise<(DistributionPool & { contractId: string }) | null> {
    const pool = await this.get(poolId);
    if (!pool?.contractId) {
      throw new Error('Pool not found');
    }

    const result = await this.ledger.exerciseAndWait<{}, DistributionPool>(POOL_TEMPLATE_ID, pool.contractId, 'ClosePool', {}, [this.party]);
    const created = result.created[0];
    return created ? { ...created.payload, contractId: created.contractId } : null;
  }

  async transferMembership(poolId: string, memberParty: string, newMemberParty: string): Promise<(PoolMembership & { contractId: string }) | null> {
    const membership = await this.getMembership(poolId, memberParty);
    if (!membership?.contractId) {
      throw new Error('Pool member not found');
    }

    const result = await this.ledger.exerciseAndWait<{ newMember: string }, PoolMembership>(
      MEMBERSHIP_TEMPLATE_ID,
      membership.contractId,
      'TransferMembership',
      { newMember: newMemberParty },
      [this.party],
    );

    const created = result.created[0];
    return created ? { ...created.payload, contractId: created.contractId } : null;
  }

  async get(poolId: string): Promise<(DistributionPool & { contractId: string }) | null> {
    const pools = await this.ledger.query<DistributionPool>(POOL_TEMPLATE_ID, { poolId }, [this.party, this.operatorParty]);
    const contract = pools[0];
    if (!contract) return null;
    return { ...contract.payload, contractId: contract.contractId };
  }

  async getMembers(poolId: string): Promise<Array<PoolMembership & { contractId: string }>> {
    const memberships = await this.ledger.query<PoolMembership>(MEMBERSHIP_TEMPLATE_ID, { poolId }, [this.party, this.operatorParty]);
    return memberships.map((entry) => ({ ...entry.payload, contractId: entry.contractId }));
  }

  async getMemberAccrued(poolId: string, memberParty: string): Promise<string> {
    const membership = await this.getMembership(poolId, memberParty);
    if (!membership) {
      return '0.000000000000000000';
    }
    const accrued = new Decimal(membership.flowRate).times(new Decimal(Date.now() - new Date(membership.claimedUpTo).getTime()).div(1000));
    return accrued.toFixed(18);
  }

  private async getMembership(poolId: string, memberParty: string): Promise<(PoolMembership & { contractId: string }) | null> {
    const memberships = await this.ledger.query<PoolMembership>(MEMBERSHIP_TEMPLATE_ID, { poolId, member: memberParty }, [this.party, this.operatorParty]);
    const contract = memberships[0];
    if (!contract) return null;
    return { ...contract.payload, contractId: contract.contractId };
  }

  private generatePoolId(asset: string, flowRate: string): string {
    return createHash('sha256').update([this.party, asset, flowRate].join(':')).digest('hex').slice(0, 32);
  }
}
