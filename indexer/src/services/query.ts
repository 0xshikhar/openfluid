import { LedgerClient } from '@openfluid/sdk';
import type { DistributionPool, PoolMembership, StreamAgreement, StreamToken } from '@openfluid/sdk';

const STREAM_TEMPLATE_ID = '#openfluid:OpenFluid.StreamAgreement:StreamAgreement';
const TOKEN_TEMPLATE_ID = '#openfluid:OpenFluid.StreamToken:StreamToken';
const POOL_TEMPLATE_ID = '#openfluid:OpenFluid.DistributionPool:DistributionPool';
const MEMBERSHIP_TEMPLATE_ID = '#openfluid:OpenFluid.DistributionPool:PoolMembership';

export class QueryService {
  constructor(
    private readonly ledger: LedgerClient,
    private readonly operatorParty: string,
  ) {}

  async getStream(streamId: string) {
    return this.ledger.query<StreamAgreement>(STREAM_TEMPLATE_ID, { streamId }, [this.operatorParty]);
  }

  async listStreamsForParty(party: string) {
    const all = await this.ledger.query<StreamAgreement>(STREAM_TEMPLATE_ID, {}, [party, this.operatorParty]);
    return all.filter((contract) => contract.payload.sender === party || contract.payload.receiver === party);
  }

  async getStreamToken(owner: string, asset: string) {
    const tokens = await this.ledger.query<StreamToken>(TOKEN_TEMPLATE_ID, { owner, asset }, [owner]);
    return tokens[0] ?? null;
  }

  async listTokensForParty(owner: string) {
    return this.ledger.query<StreamToken>(TOKEN_TEMPLATE_ID, { owner }, [owner]);
  }

  async getPool(poolId: string) {
    return this.ledger.query<DistributionPool>(POOL_TEMPLATE_ID, { poolId }, [this.operatorParty]);
  }

  async listPoolMembers(poolId: string) {
    return this.ledger.query<PoolMembership>(MEMBERSHIP_TEMPLATE_ID, { poolId }, [this.operatorParty]);
  }
}
