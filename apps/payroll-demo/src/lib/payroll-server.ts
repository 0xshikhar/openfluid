import { OpenFluidClient } from '@openfluid/sdk'
import type { OpenFluidLogger } from '@openfluid/sdk'
import type { AddMemberForm, CreatePoolForm, PayrollDemoState, PayrollPool } from './payroll-data'
import {
  buildSummary,
  defaultPayrollState,
  formatDateTime,
  toNumber,
} from './payroll-data'

const LOGGER_SCOPE = 'payroll-demo'

type LiveConfig = {
  participantUrl: string
  ledgerId: string
  token: string
  adminParty: string
  employeeParty: string
  poolId: string | null
  asset: string
  indexerUrl: string | null
}

type PayrollAction =
  | { action: 'refresh' }
  | { action: 'create'; form: CreatePoolForm }
  | { action: 'add-member'; poolId?: string; form: AddMemberForm }
  | { action: 'update-flow'; poolId?: string; form: { newFlowRate: string } }
  | { action: 'claim'; poolId?: string }
  | { action: 'remove-member'; poolId?: string; memberParty: string }
  | { action: 'close'; poolId?: string }

const POOL_TEMPLATE_ID = 'OpenFluid.DistributionPool'
const MEMBERSHIP_TEMPLATE_ID = 'OpenFluid.PoolMembership'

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

function summarizePayrollState(state: PayrollDemoState) {
  return {
    live: state.live,
    currentParty: state.currentParty,
    poolId: state.pool?.id ?? null,
    poolStatus: state.pool?.status ?? null,
    memberCount: state.pool?.members.length ?? 0,
    asset: state.pool?.asset ?? null,
    totalFlowRate: state.pool?.totalFlowRate ?? null,
    message: state.message ?? null,
  }
}

function getLiveConfig(): LiveConfig | null {
  const participantUrl = process.env.OPENFLUID_PARTICIPANT_URL
  const ledgerId = process.env.OPENFLUID_LEDGER_ID
  const token = process.env.OPENFLUID_LEDGER_TOKEN
  const adminParty = process.env.OPENFLUID_OPERATOR_PARTY ?? process.env.OPENFLUID_PARTY
  const employeeParty = process.env.OPENFLUID_PARTY
  const poolId = process.env.OPENFLUID_POOL_ID ?? null
  const asset = process.env.OPENFLUID_POOL_ASSET ?? 'USDC'
  const indexerUrl = process.env.OPENFLUID_INDEXER_URL ?? null

  if (!participantUrl || !ledgerId || !token || !adminParty || !employeeParty) {
    return null
  }

  return {
    participantUrl,
    ledgerId,
    token,
    adminParty,
    employeeParty,
    poolId,
    asset,
    indexerUrl,
  }
}

function createAdminClient(config: LiveConfig) {
  return new OpenFluidClient({
    participantUrl: config.participantUrl,
    ledgerId: config.ledgerId,
    party: config.adminParty,
    token: config.token,
    operatorParty: config.adminParty,
    logger: createDemoLogger(LOGGER_SCOPE),
  })
}

function createEmployeeClient(config: LiveConfig) {
  return new OpenFluidClient({
    participantUrl: config.participantUrl,
    ledgerId: config.ledgerId,
    party: config.employeeParty,
    token: config.token,
    operatorParty: config.adminParty,
    logger: createDemoLogger(LOGGER_SCOPE),
  })
}

async function loadPoolFromIndexer(config: LiveConfig): Promise<PayrollPool | null> {
  if (!config.indexerUrl) {
    return null
  }

  const baseUrl = config.indexerUrl.replace(/\/+$/, '')
  const poolTarget = config.poolId ? `${baseUrl}/pools/${encodeURIComponent(config.poolId)}` : null

  try {
    const poolResponse = poolTarget
      ? await fetch(poolTarget, { cache: 'no-store' })
      : null
    if (!poolResponse || !poolResponse.ok) {
      return null
    }

    const poolPayload = (await poolResponse.json()) as {
      poolId: string
      admin: string
      operator: string
      asset: string
      flowRate: string
      totalUnits: string
      status: string
    }

    const membersResponse = await fetch(
      `${baseUrl}/pools/${encodeURIComponent(poolPayload.poolId)}/members`,
      { cache: 'no-store' },
    )
    if (!membersResponse.ok) {
      return null
    }

    const membershipPayload = (await membersResponse.json()) as Array<{
      poolId: string
      poolAdmin: string
      member: string
      units: string
      flowRate: string
      claimedUpTo: string
      tokenCid: string
    }>

    return {
      id: poolPayload.poolId,
      name: 'Payroll Pool',
      admin: poolPayload.admin,
      operator: poolPayload.operator,
      asset: poolPayload.asset,
      totalFlowRate: toNumber(poolPayload.flowRate) * 3600,
      totalUnits: toNumber(poolPayload.totalUnits),
      status:
        poolPayload.status === 'StreamCompleted'
          ? 'completed'
          : poolPayload.status === 'StreamPaused'
            ? 'paused'
            : 'active',
      members: membershipPayload
        .filter((entry) => Boolean(entry.member))
        .map((entry, index) => {
          const claimedUpTo = entry.claimedUpTo ?? null
          const elapsedSeconds = claimedUpTo
            ? Math.max(0, (Date.now() - new Date(claimedUpTo).getTime()) / 1000)
            : 0
          return {
            id: String(index + 1),
            member: entry.member,
            units: toNumber(entry.units),
            accrued: toNumber(entry.flowRate) * elapsedSeconds,
            lastClaimed: formatDateTime(claimedUpTo),
          }
        }),
    }
  } catch {
    return null
  }
}

function toPool(contract: any, memberships: any[], currentParty: string): PayrollPool {
  const members = memberships
    .filter((entry) => Boolean(entry.payload?.member))
    .map((entry, index) => {
      const claimedUpTo = entry.payload.claimedUpTo ?? null
      const elapsedSeconds = claimedUpTo
        ? Math.max(0, (Date.now() - new Date(claimedUpTo).getTime()) / 1000)
        : 0
  const members = memberships
    .filter((entry) => Boolean(entry.payload?.member))
    .map((entry, index) => {
      const claimedUpTo = entry.payload.claimedUpTo ?? null
      const elapsedSeconds = claimedUpTo
        ? Math.max(0, (Date.now() - new Date(claimedUpTo).getTime()) / 1000)
        : 0

      return {
        id: String(index + 1),
        member: String(entry.payload.member),
        units: toNumber(entry.payload.units),
        accrued: toNumber(entry.payload.flowRate) * elapsedSeconds,
        lastClaimed: formatDateTime(claimedUpTo),
      }
    })
      return {
        id: String(index + 1),
        member: String(entry.payload.member),
        units: toNumber(entry.payload.units),
        accrued: toNumber(entry.payload.flowRate) * elapsedSeconds,
        lastClaimed: formatDateTime(claimedUpTo),
      }
    })

  return {
    id: String(contract.payload.poolId),
    name: 'Payroll Pool',
    admin: String(contract.payload.admin),
    operator: String(contract.payload.operator),
    asset: String(contract.payload.asset),
    totalFlowRate: toNumber(contract.payload.flowRate) * 3600,
    totalUnits: toNumber(contract.payload.totalUnits),
    status:
      contract.payload.status === 'StreamCompleted'
        ? 'completed'
        : contract.payload.status === 'StreamPaused'
          ? 'paused'
          : 'active',
    members,
  }
}

async function loadState(config: LiveConfig): Promise<PayrollDemoState> {
  const logger = createDemoLogger(LOGGER_SCOPE)
  const indexerPool = await loadPoolFromIndexer(config)
  if (indexerPool) {
    const employeeMembership = indexerPool.members.find((member) => member.member === config.employeeParty)
    const state = {
      live: true,
      currentParty: config.employeeParty,
      pool: indexerPool,
      summary: buildSummary(indexerPool),
      message: employeeMembership
        ? `Live payroll pool loaded for ${config.employeeParty} via indexer`
        : `Live payroll pool loaded for ${config.adminParty} via indexer`,
    }
    logger.info('live payroll state loaded', summarizePayrollState(state))
    return state
  }

  const client = createAdminClient(config)
  const pools = await client.query<any>(POOL_TEMPLATE_ID, config.poolId ? { poolId: config.poolId } : {})
  const poolContract = pools[0]

  if (!poolContract) {
    const state = {
      ...defaultPayrollState,
      message: 'No live payroll pool found, showing local demo data.',
    }
    logger.info('mock payroll state loaded', summarizePayrollState(state))
    return state
  }

  const memberships = await client.query<any>(MEMBERSHIP_TEMPLATE_ID, { poolId: poolContract.payload.poolId })
  const pool = toPool(poolContract, memberships, config.employeeParty)
  const employeeMembership = pool.members.find((member) => member.member === config.employeeParty)

  const state = {
    live: true,
    currentParty: config.employeeParty,
    pool,
    summary: buildSummary(pool),
    message: employeeMembership
      ? `Live payroll pool loaded for ${config.employeeParty}`
      : `Live payroll pool loaded for ${config.adminParty}`,
  }
  logger.info('live payroll state loaded', summarizePayrollState(state))
  return state
}

async function refreshState(config: LiveConfig): Promise<PayrollDemoState> {
  return loadState(config)
}

export async function loadPayrollDemoState(): Promise<PayrollDemoState> {
  const config = getLiveConfig()
  if (!config) {
    createDemoLogger(LOGGER_SCOPE).info('payroll demo not configured for live Canton', {
      live: false,
      mode: 'mock',
    })
    return defaultPayrollState
  }

  return loadState(config)
}

export async function performPayrollAction(action: PayrollAction): Promise<PayrollDemoState> {
  const config = getLiveConfig()
  if (!config) {
    throw new Error('Live payroll demo is not configured')
  }

  const logger = createDemoLogger(LOGGER_SCOPE)
  const adminClient = createAdminClient(config)
  const employeeClient = createEmployeeClient(config)
  const poolId = 'poolId' in action ? action.poolId ?? config.poolId : config.poolId
  logger.info('payroll action requested', {
    action: action.action,
    poolId: poolId ?? null,
    currentParty: config.employeeParty,
  })

  switch (action.action) {
    case 'refresh':
      return refreshState(config)
    case 'create': {
      const created = await adminClient.pools.create({
        asset: action.form.asset || config.asset,
        flowRatePerSecond: action.form.flowRatePerSecond,
        adminTokenCid: action.form.adminTokenCid,
      })
      return {
        live: true,
        currentParty: config.employeeParty,
        pool: {
          id: created.contractId,
          name: 'Payroll Pool',
          admin: created.admin,
          operator: created.operator,
          asset: created.asset,
          totalFlowRate: toNumber(created.flowRate) * 3600,
          totalUnits: toNumber(created.totalUnits),
          status: created.status === 'StreamPaused' ? 'paused' : 'active',
          members: [],
        },
        summary: buildSummary({
          id: created.contractId,
          name: 'Payroll Pool',
          admin: created.admin,
          operator: created.operator,
          asset: created.asset,
          totalFlowRate: toNumber(created.flowRate) * 3600,
          totalUnits: toNumber(created.totalUnits),
          status: created.status === 'StreamPaused' ? 'paused' : 'active',
          members: [],
        }),
        message: 'Payroll pool created',
      }
    }
    case 'add-member':
      if (!poolId) throw new Error('Pool ID is required')
      await adminClient.pools.addMember(poolId, {
        memberParty: action.form.memberParty,
        units: action.form.units,
        memberTokenCid: action.form.memberTokenCid,
      })
      return refreshState(config)
    case 'update-flow':
      if (!poolId) throw new Error('Pool ID is required')
      await adminClient.pools.updateFlowRate(poolId, action.form.newFlowRate)
      return refreshState(config)
    case 'claim':
      if (!poolId) throw new Error('Pool ID is required')
      await employeeClient.pools.claimAccrued(poolId)
      return refreshState(config)
    case 'remove-member':
      if (!poolId) throw new Error('Pool ID is required')
      await adminClient.pools.removeMember(poolId, action.memberParty)
      return refreshState(config)
    case 'close':
      if (!poolId) throw new Error('Pool ID is required')
      await adminClient.pools.close(poolId)
      return refreshState(config)
  }
}
