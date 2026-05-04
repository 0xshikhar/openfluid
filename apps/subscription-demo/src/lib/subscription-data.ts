export interface Subscription {
  id: string
  streamId: string
  serviceName: string
  subscriber: string
  provider: string
  flowRate: number
  deposit: number
  status: 'active' | 'paused' | 'cancelled'
  startDate: string
  nextBilling: string
  asset: string
}

export interface ProviderStats {
  totalSubscribers: number
  activeStreams: number
  monthlyRevenue: number
  revenueChange: number
}

export interface BalanceSnapshot {
  settled: string
  realtime: string
  flowRate: string
  lastSettled: string
}

export interface SubscriptionDemoState {
  live: boolean
  asset: string
  subscriber: string
  provider: string
  subscriptions: Subscription[]
  stats: ProviderStats
  balance?: BalanceSnapshot
}

const LABEL_ACRONYMS = new Set(['api', 'id', 'ui', 'usd', 'usdc'])

export const mockSubscriptions: Subscription[] = [
  {
    id: 'sub-001',
    streamId: 'sub-001',
    serviceName: 'Pro API Access',
    subscriber: 'Alice Corp',
    provider: 'DataService Inc',
    flowRate: 10,
    deposit: 100,
    status: 'active',
    startDate: '2026-04-01',
    nextBilling: '2026-05-01',
    asset: 'USDC',
  },
  {
    id: 'sub-002',
    streamId: 'sub-002',
    serviceName: 'Premium Support',
    subscriber: 'TechStartup',
    provider: 'DataService Inc',
    flowRate: 5,
    deposit: 50,
    status: 'active',
    startDate: '2026-04-05',
    nextBilling: '2026-05-05',
    asset: 'USDC',
  },
  {
    id: 'sub-003',
    streamId: 'sub-003',
    serviceName: 'Basic Plan',
    subscriber: 'SmallBiz LLC',
    provider: 'DataService Inc',
    flowRate: 2,
    deposit: 20,
    status: 'paused',
    startDate: '2026-04-10',
    nextBilling: '2026-05-10',
    asset: 'USDC',
  },
]

export const mockProviderStats: ProviderStats = {
  totalSubscribers: 3,
  activeStreams: 2,
  monthlyRevenue: 12240,
  revenueChange: 12.5,
}

export const defaultDemoState: SubscriptionDemoState = {
  live: false,
  asset: 'USDC',
  subscriber: 'Alice',
  provider: 'DataService Inc',
  subscriptions: mockSubscriptions,
  stats: mockProviderStats,
}

export function formatSubscriptionLabel(value: string): string {
  const cleaned = value
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')

  if (!cleaned) {
    return 'Subscription'
  }

  return cleaned
    .split(' ')
    .map((word) => {
      const lower = word.toLowerCase()
      if (LABEL_ACRONYMS.has(lower)) {
        return lower.toUpperCase()
      }

      return lower.charAt(0).toUpperCase() + lower.slice(1)
    })
    .join(' ')
}

export function toNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export function normalizeStatus(status: unknown): Subscription['status'] {
  if (status === 'StreamPaused') return 'paused'
  if (status === 'StreamCancelled' || status === 'StreamLiquidated' || status === 'StreamCompleted') {
    return 'cancelled'
  }
  return 'active'
}

export function formatIsoDate(value: unknown, fallback = new Date().toISOString()): string {
  const text = String(value ?? fallback)
  return text.includes('T') ? text.split('T')[0] : text
}

export function buildStats(subscriptions: Subscription[]): ProviderStats {
  const activeStreams = subscriptions.filter((sub) => sub.status === 'active').length
  const monthlyRevenue = subscriptions.reduce((sum, sub) => sum + sub.flowRate * 720, 0)

  return {
    totalSubscribers: subscriptions.length,
    activeStreams,
    monthlyRevenue,
    revenueChange: mockProviderStats.revenueChange,
  }
}
