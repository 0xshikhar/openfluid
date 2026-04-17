import { BalanceClient } from './balance';
import { LedgerClient } from './ledger/client';
import { PoolManager } from './pool';
import { StreamManager } from './stream';
import { TokenManager } from './token';
import type { OpenFluidClientConfig } from './types';

export class OpenFluidClient {
  private readonly ledger: LedgerClient;
  public readonly streams: StreamManager;
  public readonly tokens: TokenManager;
  public readonly pools: PoolManager;
  public readonly balance: BalanceClient;

  constructor(public readonly config: OpenFluidClientConfig) {
    this.ledger = new LedgerClient({
      participantUrl: config.participantUrl,
      token: config.token,
      userId: config.userId,
      logger: config.logger,
    });

    const operatorParty = config.operatorParty ?? config.party;

    this.streams = new StreamManager(this.ledger, config.party, operatorParty);
    this.tokens = new TokenManager(this.ledger, config.party);
    this.pools = new PoolManager(this.ledger, config.party, operatorParty);
    this.balance = new BalanceClient(this.ledger);
  }

  query<TPayload>(templateId: string, query: Record<string, unknown> = {}) {
    return this.ledger.query<TPayload>(templateId, query, this.visibleParties());
  }

  fetch<TPayload>(contractId: string) {
    return this.ledger.fetch<TPayload>(contractId, this.visibleParties());
  }

  private visibleParties(): string[] {
    return [...new Set([this.config.party, this.config.operatorParty].filter((party): party is string => Boolean(party)))];
  }
}
