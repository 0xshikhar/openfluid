import { OpenFluidClient } from '@openfluid/sdk'
import type { OpenFluidLogger } from '@openfluid/sdk'
import type { SubscriptionDemoState, Subscription } from './subscription-data'
import {
  buildStats,
  defaultDemoState,
  formatIsoDate,
  formatSubscriptionLabel,
  normalizeStatus,
  toNumber,
} from './subscription-data'

const LOGGER_SCOPE = 'subscription-demo'

type LiveConfig = {
  participantUrl: string
  ledgerId: string
  party: string
  token: string
  operatorParty: string
  asset: string
  indexerUrl: string | null
}

type LiveAction =
  | { action: 'refresh' }
  | {
      action: 'create'
      serviceName?: string
      subscriber?: string
      flowRate: string
      deposit: string
    }
  | { action: 'pause' | 'resume' | 'cancel'; streamId: string }
  | { action: 'topUp'; streamId: string; amount: string }

function createDemoLogger(scope: string): OpenFluidLogger {
  return {
    info(message, details = {}) {
      console.log(JSON.stringify({
        scope,
        level: 'info',
        ts: new Date().toISOString(),
        message,
        ...details,
      }))
    },
    error(message, details = {}) {
      console.error(JSON.stringify({
        scope,
        level: 'error',
        ts: new Date().toISOString(),
        message,
        ...details,
      }))
    },
  }
}

function summarizeSubscriptionState(state: SubscriptionDemoState) {
  return {
    live: state.live,
    asset: state.asset,
    subscriber: state.subscriber,
    provider: state.provider,
    subscriptionCount: state.subscriptions.length,
    activeCount: state.subscriptions.filter((subscription) => subscription.status === 'active').length,
    pausedCount: state.subscriptions.filter((subscription) => subscription.status === 'paused').length,
    cancelledCount: state.subscriptions.filter((subscription) => subscription.status === 'cancelled').length,
    balance: state.balance ?? null,
  }
}

function slugifyLabel(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function buildStreamId(serviceName?: string): string {
  const slug = slugifyLabel(serviceName ?? '')
  return slug || `subscription-${Date.now().toString(36)}`
}

function requirePositiveNumber(value: string, fieldName: string): number {
  const amount = toNumber(value)
  if (amount <= 0) {
    throw new Error(`${fieldName} must be greater than zero`)
  }

  return amount
}

function getLiveConfig(): LiveConfig | null {
  const participantUrl = process.env.OPENFLUID_PARTICIPANT_URL
  const ledgerId = process.env.OPENFLUID_LEDGER_ID
  const party = process.env.OPENFLUID_PARTY
  const token = process.env.OPENFLUID_LEDGER_TOKEN
  const operatorParty = process.env.OPENFLUID_OPERATOR_PARTY ?? party
  const asset = process.env.OPENFLUID_SUBSCRIPTION_ASSET ?? 'USDC'
  const indexerUrl = process.env.OPENFLUID_INDEXER_URL ?? null

  if (!participantUrl || !ledgerId || !party || !token || !operatorParty) {
    return null
  }

  return {
    participantUrl,
    ledgerId,
    party,
    token,
    operatorParty,
    asset,
    indexerUrl,
  }
}

function toSubscription(entry: any, index: number, fallbackAsset: string): Subscription {
  const payload = entry.payload ?? entry
  const flowRatePerSecond = toNumber(payload.flowRate)
  const asset = String(payload.asset ?? fallbackAsset)
  const streamId = String(payload.streamId ?? `live-${index + 1}`)

  return {
    id: streamId,
    streamId,
    serviceName: formatSubscriptionLabel(streamId),
    subscriber: String(payload.sender ?? payload.subscriber ?? 'Unknown'),
    provider: String(payload.receiver ?? payload.provider ?? 'Unknown'),
    flowRate: flowRatePerSecond * 3600,
    deposit: toNumber(payload.deposit),
    status: normalizeStatus(payload.status),
    startDate: formatIsoDate(payload.startTime),
    nextBilling: payload.endTime ? formatIsoDate(payload.endTime) : 'Open-ended',
    asset,
  }
}

async function getTokenContractId(client: OpenFluidClient, owner: string, asset: string): Promise<string> {
  const tokens = await client.query<{ owner: string; asset: string }>('OpenFluid.StreamToken', {
    owner,
    asset,
  })

  const contract = tokens[0]
  if (!contract) {
    throw new Error(`No StreamToken found for ${owner} and asset ${asset}`)
  }

  return contract.contractId
}

async function loadState(
  client: OpenFluidClient,
  asset: string,
  provider: string,
  subscriber: string,
): Promise<SubscriptionDemoState> {
  const streams = await client.query<any>('OpenFluid.StreamAgreement', {})
  const subscriptions = streams.map((entry, index) => toSubscription(entry, index, asset))
  const providerSubscriptions = subscriptions.filter((subscription) => subscription.provider === provider)

  return {
    live: true,
    asset,
    subscriber,
    provider,
    subscriptions: providerSubscriptions.length > 0 ? providerSubscriptions : subscriptions,
    stats: buildStats(providerSubscriptions.length > 0 ? providerSubscriptions : subscriptions),
  }
}

async function loadIndexerBalance(indexerUrl: string | null, party: string, asset: string) {
  if (!indexerUrl) {
    return undefined
  }

  try {
    const response = await fetch(
      `${indexerUrl.replace(/\/+$/, '')}/balance/${encodeURIComponent(party)}/${encodeURIComponent(asset)}`,
      { cache: 'no-store' },
    )

    if (!response.ok) {
      return undefined
    }

    return (await response.json()) as {
      settled: string
      realtime: string
      flowRate: string
      lastSettled: string
    }
  } catch {
    return undefined
  }
}

async function createClient(config = getLiveConfig()): Promise<OpenFluidClient | null> {
  if (!config) {
    return null
  }

  return new OpenFluidClient({
    participantUrl: config.participantUrl,
    ledgerId: config.ledgerId,
    party: config.party,
    token: config.token,
    operatorParty: config.operatorParty,
    logger: createDemoLogger(LOGGER_SCOPE),
  })
}

export async function loadSubscriptionDemoState(): Promise<SubscriptionDemoState> {
  const config = getLiveConfig()
  if (!config) {
    createDemoLogger(LOGGER_SCOPE).info('subscription demo not configured for live Canton', {
      live: false,
      mode: 'mock',
    })
    return defaultDemoState
  }

  const client = await createClient(config)
  if (!client) {
    const state = {
      live: false,
      asset: config.asset,
      subscriber: config.party,
      provider: config.operatorParty,
      subscriptions: [],
      stats: buildStats([]),
    }
    createDemoLogger(LOGGER_SCOPE).info('subscription demo fell back to mock state', summarizeSubscriptionState(state))
    return state
  }

  const state = await loadState(client, config.asset, config.operatorParty, config.party)
  const hydrated = {
    ...state,
    balance: await loadIndexerBalance(config.indexerUrl, config.party, config.asset),
  }
  createDemoLogger(LOGGER_SCOPE).info('live subscription state loaded', summarizeSubscriptionState(hydrated))
  return hydrated
}

export async function performSubscriptionAction(action: LiveAction): Promise<SubscriptionDemoState> {
  const config = getLiveConfig()
  if (!config) {
    throw new Error('Live subscription demo is not configured')
  }

  const logger = createDemoLogger(LOGGER_SCOPE)
  const client = await createClient(config)
  if (!client) {
    throw new Error('Unable to initialize OpenFluid client')
  }

  logger.info('subscription action requested', {
    action: action.action,
    streamId: 'streamId' in action ? action.streamId : null,
    subscriber: config.party,
    provider: config.operatorParty,
  })

  try {
    switch (action.action) {
      case 'refresh': {
        const state = {
          ...(await loadState(client, config.asset, config.operatorParty, config.party)),
          balance: await loadIndexerBalance(config.indexerUrl, config.party, config.asset),
        }
        logger.info('subscription action completed', {
          action: 'refresh',
          result: summarizeSubscriptionState(state),
        })
        return state
      }
      case 'create': {
        const flowRatePerHour = requirePositiveNumber(action.flowRate, 'Flow rate')
        const deposit = requirePositiveNumber(action.deposit, 'Deposit')
        const senderTokenCid = await getTokenContractId(client, config.party, config.asset)
        const receiverTokenCid = await getTokenContractId(client, config.operatorParty, config.asset)
        const created = await client.streams.create({
          streamId: buildStreamId(action.serviceName),
          receiver: config.operatorParty,
          asset: config.asset,
          flowRatePerSecond: (flowRatePerHour / 3600).toFixed(10),
          deposit: deposit.toFixed(10),
          senderTokenCid,
          receiverTokenCid,
        })
        const state = {
          ...(await loadState(client, config.asset, config.operatorParty, config.party)),
          balance: await loadIndexerBalance(config.indexerUrl, config.party, config.asset),
        }
        logger.info('subscription action completed', {
          action: 'create',
          streamId: created.streamId,
          serviceName: action.serviceName ?? created.streamId,
          receiver: created.receiver,
          result: summarizeSubscriptionState(state),
        })
        return state
      }
      case 'pause': {
        const paused = await client.streams.pause(action.streamId)
        const state = {
          ...(await loadState(client, config.asset, config.operatorParty, config.party)),
          balance: await loadIndexerBalance(config.indexerUrl, config.party, config.asset),
        }
        logger.info('subscription action completed', {
          action: 'pause',
          streamId: action.streamId,
          status: paused?.status ?? 'unknown',
          result: summarizeSubscriptionState(state),
        })
        return state
      }
      case 'resume': {
        const resumed = await client.streams.resume(action.streamId)
        const state = {
          ...(await loadState(client, config.asset, config.operatorParty, config.party)),
          balance: await loadIndexerBalance(config.indexerUrl, config.party, config.asset),
        }
        logger.info('subscription action completed', {
          action: 'resume',
          streamId: action.streamId,
          status: resumed?.status ?? 'unknown',
          result: summarizeSubscriptionState(state),
        })
        return state
      }
      case 'cancel': {
        await client.streams.cancel(action.streamId)
        const state = {
          ...(await loadState(client, config.asset, config.operatorParty, config.party)),
          balance: await loadIndexerBalance(config.indexerUrl, config.party, config.asset),
        }
        logger.info('subscription action completed', {
          action: 'cancel',
          streamId: action.streamId,
          result: summarizeSubscriptionState(state),
        })
        return state
      }
      case 'topUp': {
        const updated = await client.streams.topUpDeposit(
          action.streamId,
          requirePositiveNumber(action.amount, 'Top-up amount').toFixed(10),
        )
        const state = {
          ...(await loadState(client, config.asset, config.operatorParty, config.party)),
          balance: await loadIndexerBalance(config.indexerUrl, config.party, config.asset),
        }
        logger.info('subscription action completed', {
          action: 'topUp',
          streamId: action.streamId,
          amount: action.amount,
          status: updated?.status ?? 'unknown',
          result: summarizeSubscriptionState(state),
        })
        return state
      }
    }
  } catch (error) {
    logger.error?.('subscription action failed', {
      action: action.action,
      streamId: 'streamId' in action ? action.streamId : null,
      error: error instanceof Error ? error.message : String(error),
    })
    throw error
  }
}
