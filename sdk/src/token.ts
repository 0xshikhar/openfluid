import Decimal from 'decimal.js';
import type { LedgerClient } from './ledger/client';
import type { StreamToken } from './types';
import { defaultDepositForRate, toDecimalString } from './decimal';

const TEMPLATE_ID = '#openfluid:OpenFluid.StreamToken:StreamToken';

function uniqueParties(parties: Array<string | undefined>): string[] {
  return [...new Set(parties.filter((party): party is string => Boolean(party)))];
}

export class TokenManager {
  constructor(private readonly ledger: LedgerClient, private readonly party: string) {}

  async wrap(params: {
    asset: string;
    initialBalance: string;
    issuer?: string;
    owner?: string;
    observers?: string[];
  }): Promise<StreamToken & { contractId: string }> {
    const issuer = params.issuer ?? this.party;
    const owner = params.owner ?? this.party;
    const observers = params.observers ?? [];
    const actAs = uniqueParties([issuer, owner]);
    const readAs = uniqueParties([issuer, owner, ...observers]);
    const token = await this.ledger.createAndWait<StreamToken>(TEMPLATE_ID, {
      issuer,
      owner,
      asset: params.asset,
      flowRate: '0.000000000000000000',
      lastSettled: new Date().toISOString(),
      balance: toDecimalString(params.initialBalance),
      observers,
    }, actAs, readAs);

    const created = token.created[0];
    return created
      ? { ...created.payload, contractId: created.contractId }
      : {
          issuer,
          owner: owner,
          asset: params.asset,
          flowRate: '0.000000000000000000',
          lastSettled: new Date().toISOString(),
          balance: toDecimalString(params.initialBalance),
          observers,
          contractId: '',
        };
  }

  async settle(contractId: string): Promise<(StreamToken & { contractId: string }) | null> {
    const result = await this.ledger.exerciseAndWait<{}, StreamToken>(TEMPLATE_ID, contractId, 'Settle', {}, [this.party]);
    const created = result.created[0];
    return created ? { ...created.payload, contractId: created.contractId } : null;
  }

  async transfer(contractId: string, newOwner: string): Promise<(StreamToken & { contractId: string }) | null> {
    const result = await this.ledger.exerciseAndWait<{ newOwner: string }, StreamToken>(TEMPLATE_ID, contractId, 'Transfer', {
      newOwner,
    }, [this.party]);
    const created = result.created[0];
    return created ? { ...created.payload, contractId: created.contractId } : null;
  }

  async unwrap(contractId: string): Promise<void> {
    await this.ledger.exerciseAndWait<{}, unknown>(TEMPLATE_ID, contractId, 'Unwrap', {}, [this.party]);
  }

  defaultDepositForRate(flowRatePerSecond: string): string {
    return defaultDepositForRate(flowRatePerSecond);
  }

  realtimeBalance(token: StreamToken, now = new Date()): string {
    const elapsedSeconds = new Decimal(now.getTime() - new Date(token.lastSettled).getTime()).div(1000);
    return new Decimal(token.balance).plus(new Decimal(token.flowRate).times(elapsedSeconds)).toFixed(18);
  }
}
