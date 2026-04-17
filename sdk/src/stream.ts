import Decimal from 'decimal.js';
import { createHash } from 'crypto';
import type { LedgerClient } from './ledger/client';
import type { LedgerContract } from './types';
import type { StreamAgreement, StreamManagerParams, StreamProposal } from './types';
import { defaultDepositForRate } from './decimal';

const AGREEMENT_TEMPLATE_ID = '#openfluid:OpenFluid.StreamAgreement:StreamAgreement';
const PROPOSAL_TEMPLATE_ID = '#openfluid:OpenFluid.StreamAgreement:StreamProposal';

export class StreamManager {
  constructor(
    private readonly ledger: LedgerClient,
    private readonly party: string,
    private readonly operatorParty: string,
  ) {}

  async get(streamId: string): Promise<(StreamAgreement & { contractId: string }) | null> {
    const streams = await this.ledger.query<StreamAgreement>(AGREEMENT_TEMPLATE_ID, { streamId }, [this.party, this.operatorParty]);
    const contract = streams[0];
    if (!contract) return null;
    return { ...contract.payload, contractId: contract.contractId };
  }

  async create(params: StreamManagerParams): Promise<StreamAgreement & { contractId: string }> {
    const deposit = params.deposit ?? defaultDepositForRate(params.flowRatePerSecond);
    const now = new Date().toISOString();
    const proposal: StreamProposal = {
      streamId: params.streamId ?? this.generateStreamId(params.receiver, params.asset, params.flowRatePerSecond, now),
      sender: this.party,
      receiver: params.receiver,
      operator: this.operatorParty,
      asset: params.asset,
      flowRate: params.flowRatePerSecond,
      startTime: now,
      endTime: params.endTime ?? null,
      deposit,
      complianceRef: params.complianceRefId ?? null,
      senderTokenCid: params.senderTokenCid,
      receiverTokenCid: params.receiverTokenCid,
    };

    const createdProposal = await this.ledger.createAndWait<StreamProposal>(PROPOSAL_TEMPLATE_ID, proposal, [this.party]);
    const proposalContractId = createdProposal.created[0]?.contractId;
    if (!proposalContractId) {
      throw new Error('Failed to create StreamProposal');
    }

    const accepted = await this.ledger.exerciseAndWait<{}, StreamAgreement>(
      PROPOSAL_TEMPLATE_ID,
      proposalContractId,
      'AcceptProposal',
      {},
      [this.operatorParty],
    );

    const created = accepted.created.find(
      (entry): entry is LedgerContract<StreamAgreement> =>
        typeof entry.payload === 'object'
        && entry.payload !== null
        && 'streamId' in entry.payload
        && (entry.payload as StreamAgreement).streamId === proposal.streamId,
    );
    const agreement = created?.payload;
    if (!agreement) {
      throw new Error('Failed to accept StreamProposal');
    }

    return { ...agreement, contractId: created.contractId };
  }

  async cancel(streamId: string): Promise<void> {
    const stream = await this.get(streamId);
    if (!stream?.contractId) {
      throw new Error('Stream not found');
    }

    await this.ledger.exerciseAndWait<{ canceller: string }, unknown>(
      AGREEMENT_TEMPLATE_ID,
      stream.contractId,
      'CancelStream',
      { canceller: this.party },
      [this.party],
    );
  }

  async pause(streamId: string): Promise<(StreamAgreement & { contractId: string }) | null> {
    const stream = await this.get(streamId);
    if (!stream?.contractId) {
      throw new Error('Stream not found');
    }

    const result = await this.ledger.exerciseAndWait<{}, StreamAgreement>(
      AGREEMENT_TEMPLATE_ID,
      stream.contractId,
      'PauseStream',
      {},
      [this.party],
    );
    const created = result.created[0];
    return created ? { ...created.payload, contractId: created.contractId } : null;
  }

  async resume(streamId: string): Promise<(StreamAgreement & { contractId: string }) | null> {
    const stream = await this.get(streamId);
    if (!stream?.contractId) {
      throw new Error('Stream not found');
    }

    const result = await this.ledger.exerciseAndWait<{}, StreamAgreement>(
      AGREEMENT_TEMPLATE_ID,
      stream.contractId,
      'ResumeStream',
      {},
      [this.party],
    );
    const created = result.created[0];
    return created ? { ...created.payload, contractId: created.contractId } : null;
  }

  async modifyFlowRate(streamId: string, newRate: string, additionalDeposit = '0'): Promise<(StreamAgreement & { contractId: string }) | null> {
    const stream = await this.get(streamId);
    if (!stream?.contractId) {
      throw new Error('Stream not found');
    }

    const result = await this.ledger.exerciseAndWait<{ newFlowRate: string; additionalDepo: string }, StreamAgreement>(
      AGREEMENT_TEMPLATE_ID,
      stream.contractId,
      'ModifyFlowRate',
      {
        newFlowRate: new Decimal(newRate).toFixed(18),
        additionalDepo: new Decimal(additionalDeposit).toFixed(18),
      },
      [this.party],
    );
    const created = result.created[0];
    return created ? { ...created.payload, contractId: created.contractId } : null;
  }

  async topUpDeposit(streamId: string, amount: string): Promise<(StreamAgreement & { contractId: string }) | null> {
    const stream = await this.get(streamId);
    if (!stream?.contractId) {
      throw new Error('Stream not found');
    }

    const result = await this.ledger.exerciseAndWait<{ amount: string }, StreamAgreement>(
      AGREEMENT_TEMPLATE_ID,
      stream.contractId,
      'TopUpDeposit',
      { amount: new Decimal(amount).toFixed(18) },
      [this.party],
    );
    const created = result.created[0];
    return created ? { ...created.payload, contractId: created.contractId } : null;
  }

  async listByParty(party: string): Promise<StreamAgreement[]> {
    const agreements = await this.ledger.query<StreamAgreement>(AGREEMENT_TEMPLATE_ID, {}, [party, this.operatorParty]);
    return agreements
      .map((entry) => entry.payload)
      .filter((agreement) => agreement.sender === party || agreement.receiver === party);
  }

  private generateStreamId(receiver: string, asset: string, flowRate: string, nowIso: string): string {
    const seed = [this.party, receiver, asset, flowRate, nowIso].join(':');
    return createHash('sha256').update(seed).digest('hex').slice(0, 32);
  }
}
