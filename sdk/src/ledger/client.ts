import { randomUUID } from 'node:crypto';
import type { LedgerContract, OpenFluidLogger } from '../types';

export interface LedgerClientOptions {
  participantUrl: string;
  ledgerId?: string;
  token: string;
  userId?: string;
  logger?: OpenFluidLogger;
}

export interface LedgerExerciseResult<T = unknown> {
  created: Array<LedgerContract<T>>;
  raw?: unknown;
}

type JsonApiCreatedEvent = {
  CreatedEvent?: {
    contractId: string;
    createArgument: unknown;
  };
};

type JsonApiTransaction = {
  events?: Array<JsonApiCreatedEvent | { ExercisedEvent?: unknown } | { ArchivedEvent?: unknown }>;
};

type SubmitAndWaitForTransactionResponse = {
  transaction: JsonApiTransaction;
};

type ContractByIdResponse = {
  createdEvent?: {
    contractId: string;
    templateId: string;
    createArgument: unknown;
  };
};

type ActiveContractResponse = {
  contractEntry?: {
    JsActiveContract?: {
      createdEvent?: {
        contractId: string;
        createArgument: unknown;
      };
    };
  };
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function matchesQuery(payload: unknown, query: Record<string, unknown>): boolean {
  if (!isPlainObject(payload)) return false;

  for (const [key, expected] of Object.entries(query)) {
    const actual = payload[key];
    if (Array.isArray(expected)) {
      if (!Array.isArray(actual) || actual.length !== expected.length) {
        return false;
      }

      for (let index = 0; index < expected.length; index += 1) {
        if (JSON.stringify(actual[index]) !== JSON.stringify(expected[index])) {
          return false;
        }
      }
      continue;
    }

    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      return false;
    }
  }

  return true;
}

function extractCreatedContracts<T>(transaction: JsonApiTransaction | undefined): Array<LedgerContract<T>> {
  const created: Array<LedgerContract<T>> = [];
  for (const event of transaction?.events ?? []) {
    const createdEvent = 'CreatedEvent' in event ? event.CreatedEvent : undefined;
    if (!createdEvent) continue;

    created.push({
      contractId: createdEvent.contractId,
      payload: createdEvent.createArgument as T,
    });
  }

  return created;
}

export class LedgerClient {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly userId: string;
  private readonly logger?: OpenFluidLogger;

  constructor(options: LedgerClientOptions) {
    this.baseUrl = options.participantUrl.replace(/\/+$/, '');
    this.token = options.token;
    this.userId = options.userId ?? 'ledger-api-user';
    this.logger = options.logger;
  }

  async query<TPayload>(
    templateId: string,
    query: Record<string, unknown> = {},
    parties: string[] = [],
  ): Promise<Array<LedgerContract<TPayload>>> {
    if (parties.length === 0) {
      return [];
    }

    const activeAtOffset = await this.getLedgerEnd();
    const response = await this.request<unknown>('/v2/state/active-contracts', {
      method: 'POST',
      body: JSON.stringify({
        filter: {
          filtersByParty: Object.fromEntries(
            parties.map((party) => [
              party,
              {
                inclusive: {
                  templateFilters: [
                    {
                      templateId,
                      includeCreatedEventBlob: false,
                    },
                  ],
                },
              },
            ]),
          ),
        },
        activeAtOffset,
        verbose: false,
      }),
    });

    const entries = Array.isArray(response)
      ? response
      : Array.isArray((response as { result?: unknown[] } | null)?.result)
        ? ((response as { result?: unknown[] }).result ?? [])
        : [];

    return entries
      .map((entry) => {
        const active = entry as ActiveContractResponse;
        const createdEvent = active.contractEntry?.JsActiveContract?.createdEvent;
        if (createdEvent) {
          return {
            contractId: createdEvent.contractId,
            payload: createdEvent.createArgument,
          };
        }

        const fallback = entry as { contractId?: string; payload?: unknown; createArgument?: unknown };
        if (fallback.contractId && fallback.payload !== undefined) {
          return {
            contractId: fallback.contractId,
            payload: fallback.payload,
          };
        }

        if (fallback.contractId && fallback.createArgument !== undefined) {
          return {
            contractId: fallback.contractId,
            payload: fallback.createArgument,
          };
        }

        return null;
      })
      .filter((entry): entry is LedgerContract<TPayload> => Boolean(entry))
      .filter((entry) => matchesQuery(entry.payload, query))
      .map((entry) => ({
        contractId: entry.contractId,
        payload: entry.payload as TPayload,
      }));
  }

  private async getLedgerEnd(): Promise<number> {
    const response = await this.request<{ offset: number }>('/v2/state/ledger-end', {
      method: 'GET',
    });

    return response.offset;
  }

  async fetch<TPayload>(contractId: string, queryingParties: string[] = []): Promise<LedgerContract<TPayload> | null> {
    try {
      const response = await this.request<ContractByIdResponse>('/v2/contracts/contract-by-id', {
        method: 'POST',
        body: JSON.stringify({
          contractId,
          queryingParties,
        }),
      });

      const createdEvent = response.createdEvent;
      if (!createdEvent) {
        return null;
      }

      return {
        contractId: createdEvent.contractId,
        payload: createdEvent.createArgument as TPayload,
      };
    } catch {
      return null;
    }
  }

  async createAndWait<TPayload>(
    templateId: string,
    payload: TPayload,
    actAs: string[],
    readAs: string[] = actAs,
  ): Promise<LedgerExerciseResult<TPayload>> {
    const commandId = this.makeCommandId('create');
    this.logger?.info('ledger command started', {
      kind: 'create',
      commandId,
      templateId,
      actAs,
      readAs,
    });

    try {
      const response = await this.request<SubmitAndWaitForTransactionResponse>('/v2/commands/submit-and-wait-for-transaction', {
        method: 'POST',
        body: JSON.stringify({
          commands: {
            commands: [
              {
                CreateCommand: {
                  templateId,
                  createArguments: payload,
                },
              },
            ],
            commandId,
            userId: this.userId,
            actAs,
            readAs,
          },
        }),
      });

      const created = extractCreatedContracts<TPayload>(response.transaction);
      this.logger?.info('ledger command completed', {
        kind: 'create',
        commandId,
        templateId,
        actAs,
        readAs,
        eventCount: response.transaction?.events?.length ?? 0,
        createdContractIds: created.map((entry) => entry.contractId),
        createdContracts: created,
      });

      return {
        created,
        raw: response.transaction,
      };
    } catch (error) {
      this.logger?.error?.('ledger command failed', {
        kind: 'create',
        commandId,
        templateId,
        actAs,
        readAs,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  async exerciseAndWait<TArgument, TCreated = unknown>(
    templateId: string,
    contractId: string,
    choice: string,
    argument: TArgument,
    actAs: string[],
    readAs: string[] = actAs,
  ): Promise<LedgerExerciseResult<TCreated>> {
    const commandId = this.makeCommandId('exercise');
    this.logger?.info('ledger command started', {
      kind: 'exercise',
      commandId,
      templateId,
      choice,
      contractId,
      actAs,
      readAs,
    });

    try {
      const response = await this.request<SubmitAndWaitForTransactionResponse>('/v2/commands/submit-and-wait-for-transaction', {
        method: 'POST',
        body: JSON.stringify({
          commands: {
            commands: [
              {
                ExerciseCommand: {
                  templateId,
                  contractId,
                  choice,
                  choiceArgument: argument,
                },
              },
            ],
            commandId,
            userId: this.userId,
            actAs,
            readAs,
          },
        }),
      });

      const created = extractCreatedContracts<TCreated>(response.transaction);
      this.logger?.info('ledger command completed', {
        kind: 'exercise',
        commandId,
        templateId,
        choice,
        contractId,
        actAs,
        readAs,
        eventCount: response.transaction?.events?.length ?? 0,
        createdContractIds: created.map((entry) => entry.contractId),
        createdContracts: created,
      });

      return {
        created,
        raw: response.transaction,
      };
    } catch (error) {
      this.logger?.error?.('ledger command failed', {
        kind: 'exercise',
        commandId,
        templateId,
        choice,
        contractId,
        actAs,
        readAs,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  private makeCommandId(prefix: string): string {
    return `${prefix}-${randomUUID()}`;
  }

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(init.headers ?? {}),
      },
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Ledger request failed (${response.status}): ${text}`);
    }

    return (await response.json()) as T;
  }
}
