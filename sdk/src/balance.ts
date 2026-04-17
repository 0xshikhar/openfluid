import Decimal from 'decimal.js';
import type { LedgerClient } from './ledger/client';
import type { BalanceSnapshot, StreamToken } from './types';

const TOKEN_TEMPLATE_ID = '#openfluid:OpenFluid.StreamToken:StreamToken';

export class BalanceClient {
  constructor(private readonly ledger: LedgerClient) {}

  async get(party: string, asset: string): Promise<BalanceSnapshot> {
    const tokens = await this.ledger.query<StreamToken>(TOKEN_TEMPLATE_ID, { owner: party, asset }, [party]);
    const token = tokens[0]?.payload;

    if (!token) {
      return {
        settled: '0.000000000000000000',
        realtime: '0.000000000000000000',
        lastSettled: new Date().toISOString(),
      };
    }

    const settled = token.balance;
    const elapsedSeconds = new Decimal(Date.now() - new Date(token.lastSettled).getTime()).div(1000);
    const realtime = new Decimal(token.balance)
      .plus(new Decimal(token.flowRate).times(elapsedSeconds))
      .toFixed(18);

    return {
      settled,
      realtime,
      lastSettled: token.lastSettled,
    };
  }

  async getAllBalances(party: string): Promise<Record<string, BalanceSnapshot>> {
    const tokens = await this.ledger.query<StreamToken>(TOKEN_TEMPLATE_ID, { owner: party }, [party]);
    const balances: Record<string, BalanceSnapshot> = {};

    for (const token of tokens) {
      balances[token.payload.asset] = await this.get(party, token.payload.asset);
    }

    return balances;
  }

  subscribe(
    party: string,
    asset: string,
    callback: (balance: BalanceSnapshot) => void,
    intervalMs = 5000,
  ): () => void {
    const timer = setInterval(async () => {
      callback(await this.get(party, asset));
    }, intervalMs);

    return () => clearInterval(timer);
  }
}
