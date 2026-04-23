import Decimal from 'decimal.js';
import type { QueryService } from './query';

export interface Balance {
  settled: string;
  realtime: string;
  flowRate: string;
  lastSettled: string;
}

export class BalanceService {
  constructor(private readonly query: QueryService) {}

  async getBalance(party: string, asset: string): Promise<Balance> {
    const token = await this.query.getStreamToken(party, asset);

    if (!token) {
      return {
        settled: '0.000000000000000000',
        realtime: '0.000000000000000000',
        flowRate: '0.000000000000000000',
        lastSettled: new Date().toISOString(),
      };
    }

    const payload = token.payload;
    const elapsedSeconds = new Decimal(Date.now() - new Date(payload.lastSettled).getTime()).div(1000);

    return {
      settled: payload.balance,
      realtime: new Decimal(payload.balance).plus(new Decimal(payload.flowRate).times(elapsedSeconds)).toFixed(18),
      flowRate: payload.flowRate,
      lastSettled: payload.lastSettled,
    };
  }

  async getAllBalances(party: string): Promise<Record<string, Balance>> {
    const balances: Record<string, Balance> = {};
    const tokens = await this.query.listTokensForParty(party);

    for (const token of tokens) {
      balances[token.payload.asset] = await this.getBalance(party, token.payload.asset);
    }

    return balances;
  }
}
