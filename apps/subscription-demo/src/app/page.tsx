'use client'

import Image from 'next/image'
import { useEffect, useState } from 'react'
import {
  defaultDemoState,
  type BalanceSnapshot,
  type ProviderStats,
  type Subscription,
  type SubscriptionDemoState,
  mockProviderStats,
  mockSubscriptions,
} from '@/lib/subscription-data'

interface NewSubscriptionForm {
  serviceName: string
  subscriber: string
  flowRate: string
  deposit: string
}

type DemoMode = 'mock' | 'live'

const liveEndpoint = '/api/subscription-demo'

const shellCard = 'of-surface'
const softCard = 'of-surface-soft'
const pillClass = 'of-pill'
const chipClass = 'of-chip'
const primaryButton = 'of-btn-primary'
const secondaryButton = 'of-btn-secondary'

function deriveMockState(): SubscriptionDemoState {
  return {
    live: false,
    asset: defaultDemoState.asset,
    subscriber: defaultDemoState.subscriber,
    provider: defaultDemoState.provider,
    subscriptions: mockSubscriptions,
    stats: mockProviderStats,
  }
}

function formatMoney(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 2 })
}

function StatCard({
  label,
  value,
  accent = false,
  note,
}: {
  label: string
  value: string | number
  accent?: boolean
  note?: string
}) {
  return (
    <div className="rounded-[24px] border border-[var(--of-border)] bg-[var(--of-canvas-alt)] p-5">
      <p className="text-xs uppercase tracking-[0.3em] text-[var(--of-muted)]">{label}</p>
      <p className={`mt-3 text-3xl font-semibold tracking-[-0.04em] ${accent ? 'text-[var(--of-green)]' : 'text-[var(--of-text)]'}`}>
        {value}
      </p>
      {note ? <p className="mt-2 text-sm leading-6 text-[var(--of-muted)]">{note}</p> : null}
    </div>
  )
}

function KeyValue({
  label,
  value,
}: {
  label: string
  value: string
}) {
  return (
    <div className="w-full min-w-0 rounded-[22px] border border-[var(--of-border)] bg-white p-4">
      <p className="text-xs uppercase tracking-[0.28em] text-[var(--of-muted)]">{label}</p>
      <p
        className="mt-2 break-all whitespace-normal text-sm font-medium leading-6 text-[var(--of-text)]"
        style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
      >
        {value}
      </p>
    </div>
  )
}

function LifecycleStep({
  index,
  title,
  description,
}: {
  index: string
  title: string
  description: string
}) {
  return (
    <div className="flex gap-3 rounded-[22px] border border-[var(--of-border)] bg-white px-4 py-3">
      <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[rgba(0,143,85,0.1)] text-xs font-semibold text-[var(--of-green)]">
        {index}
      </div>
      <div>
        <p className="font-medium text-[var(--of-text)]">{title}</p>
        <p className="mt-1 text-sm leading-6 text-[var(--of-muted)]">{description}</p>
      </div>
    </div>
  )
}

type ActivityTone = 'success' | 'info' | 'warning'

interface ActivityEntry {
  id: string
  title: string
  detail: string
  tone: ActivityTone
  time: string
}

function toneClasses(tone: ActivityTone): string {
  if (tone === 'success') {
    return 'bg-[rgba(0,143,85,0.12)] text-[var(--of-green)]'
  }

  if (tone === 'warning') {
    return 'bg-amber-100 text-amber-700'
  }

  return 'bg-[rgba(164,255,49,0.18)] text-[#6b8b21]'
}

function ActivityLog({ entries }: { entries: ActivityEntry[] }) {
  return (
    <div className={`${softCard} min-w-0 p-6`}>
      <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">Activity log</p>
      <div className="mt-4 space-y-3">
        {entries.map((entry) => (
          <div key={entry.id} className="rounded-[22px] border border-[var(--of-border)] bg-white p-4">
            <div className="flex items-start gap-3">
              <span className={`mt-1 flex h-3 w-3 shrink-0 rounded-full ${toneClasses(entry.tone)}`} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-medium text-[var(--of-text)]">{entry.title}</p>
                  <span className="text-xs text-[var(--of-muted)]">{entry.time}</span>
                </div>
                <p
                  className="mt-1 break-all whitespace-normal text-sm leading-6 text-[var(--of-muted)]"
                  style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                >
                  {entry.detail}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function SubscriptionDemo() {
  const [mode, setMode] = useState<DemoMode>('mock')
  const [activeTab, setActiveTab] = useState<'subscriber' | 'provider'>('subscriber')
  const [asset, setAsset] = useState<string>(defaultDemoState.asset)
  const [subscriptions, setSubscriptions] = useState<Subscription[]>(mockSubscriptions)
  const [stats, setStats] = useState<ProviderStats>(mockProviderStats)
  const [balance, setBalance] = useState<BalanceSnapshot | null>(null)
  const [statusMessage, setStatusMessage] = useState<string>('Loading demo state...')
  const [subscriberParty, setSubscriberParty] = useState<string>(defaultDemoState.subscriber)
  const [providerParty, setProviderParty] = useState<string>(defaultDemoState.provider)
  const [showCreate, setShowCreate] = useState(false)
  const [newSub, setNewSub] = useState<NewSubscriptionForm>({
    serviceName: '',
    subscriber: '',
    flowRate: '',
    deposit: '',
  })
  const [logs, setLogs] = useState<ActivityEntry[]>([
    {
      id: 'init',
      title: 'Demo ready',
      detail: 'Loading subscription state and waiting for a live or local Canton response.',
      tone: 'info',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ])

  const appendLog = (title: string, detail: string, tone: ActivityTone = 'info') => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    setLogs((prev) => [{ id, title, detail, tone, time }, ...prev].slice(0, 6))
  }

  const syncState = async () => {
    try {
      const response = await fetch(liveEndpoint, { cache: 'no-store' })
      if (!response.ok) {
        throw new Error('Live demo is not configured')
      }

      const state = (await response.json()) as SubscriptionDemoState
      setMode(state.live ? 'live' : 'mock')
      setAsset(state.asset)
      setSubscriptions(state.subscriptions)
      setStats(state.stats)
      setBalance(state.balance ?? null)
      setSubscriberParty(state.subscriber)
      setProviderParty(state.provider)
      setStatusMessage(
        state.live
          ? `Live Canton data for ${state.provider} using ${state.asset} subscriptions`
          : 'Running in local demo mode. Configure Canton env vars for live data.',
      )
      appendLog(
        state.live ? 'Synced live subscription state' : 'Loaded local subscription state',
        state.live
          ? `Pulled live Canton data for ${state.provider}.`
          : 'Loaded the seeded local fallback data.',
        'success',
      )
      return true
    } catch {
      const fallback = deriveMockState()
      setMode('mock')
      setAsset(fallback.asset)
      setSubscriptions(fallback.subscriptions)
      setStats(fallback.stats)
      setBalance(null)
      setSubscriberParty(fallback.subscriber)
      setProviderParty(fallback.provider)
      setStatusMessage('Running in local demo mode. Configure Canton env vars for live data.')
      appendLog(
        'Using local subscription state',
        'Live Canton data was not available, so the demo fell back to the seeded local state.',
      )
      return false
    }
  }

  useEffect(() => {
    void syncState()
  }, [])

  useEffect(() => {
    if (mode !== 'mock') {
      return
    }

    const interval = setInterval(() => {
      setSubscriptions((prev) =>
        prev.map((sub) =>
          sub.status === 'active'
            ? { ...sub, deposit: Math.max(0, sub.deposit - sub.flowRate / 3600) }
            : sub,
        ),
      )
    }, 1000)

    return () => clearInterval(interval)
  }, [mode])

  const describeAction = (action: Record<string, unknown>): { title: string; detail: string; tone: ActivityTone } => {
    const actionName = typeof action.action === 'string' ? action.action : 'update'

    switch (actionName) {
      case 'create':
        return {
          title: 'Created subscription',
          detail: `Opened a subscription for ${String(action.serviceName ?? 'the service')} and ${String(action.subscriber ?? 'the subscriber')}.`,
          tone: 'success',
        }
      case 'cancel':
        return {
          title: 'Cancelled subscription',
          detail: `Closed live stream ${String(action.streamId ?? 'unknown stream')}.`,
          tone: 'warning',
        }
      case 'pause':
        return {
          title: 'Paused subscription',
          detail: `Paused live stream ${String(action.streamId ?? 'unknown stream')}.`,
          tone: 'warning',
        }
      case 'resume':
        return {
          title: 'Resumed subscription',
          detail: `Resumed live stream ${String(action.streamId ?? 'unknown stream')}.`,
          tone: 'success',
        }
      case 'topUp':
        return {
          title: 'Topped up subscription',
          detail: `Added ${String(action.amount ?? '0')} to stream ${String(action.streamId ?? 'unknown stream')}.`,
          tone: 'success',
        }
      default:
        return {
          title: 'Applied live action',
          detail: `Ran ${actionName} against the live Canton subscription state.`,
          tone: 'success',
        }
    }
  }

  const callLiveAction = async (action: Record<string, unknown>) => {
    const response = await fetch(liveEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(action),
    })

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: string } | null
      throw new Error(payload?.error ?? 'Unable to update live subscription state')
    }

    const state = (await response.json()) as SubscriptionDemoState
    setMode('live')
    setAsset(state.asset)
    setSubscriptions(state.subscriptions)
    setStats(state.stats)
    setBalance(state.balance ?? null)
    setSubscriberParty(state.subscriber)
    setProviderParty(state.provider)
    setStatusMessage(`Live Canton update applied for ${state.provider}`)
    const entry = describeAction(action)
    appendLog(entry.title, entry.detail, entry.tone)
  }

  const handleRefresh = async () => {
    if (mode === 'live') {
      await syncState()
      return
    }

    setSubscriptions(mockSubscriptions)
    setStats(mockProviderStats)
    setBalance(null)
    setAsset(defaultDemoState.asset)
    setSubscriberParty(defaultDemoState.subscriber)
    setProviderParty(defaultDemoState.provider)
    setStatusMessage('Local demo state reset.')
    appendLog('Refreshed local subscription state', 'The demo was reset to the seeded fallback data.')
  }

  const handleCancel = async (id: string) => {
    if (mode === 'live') {
      await callLiveAction({ action: 'cancel', streamId: id })
      return
    }

    setSubscriptions((prev) => prev.map((sub) => (sub.id === id ? { ...sub, status: 'cancelled' } : sub)))
    appendLog('Cancelled subscription', `Subscription ${id} was cancelled locally.`, 'warning')
  }

  const handlePause = async (id: string) => {
    if (mode === 'live') {
      await callLiveAction({ action: 'pause', streamId: id })
      return
    }

    setSubscriptions((prev) => prev.map((sub) => (sub.id === id ? { ...sub, status: 'paused' } : sub)))
    appendLog('Paused subscription', `Subscription ${id} was paused locally.`, 'warning')
  }

  const handleResume = async (id: string) => {
    if (mode === 'live') {
      await callLiveAction({ action: 'resume', streamId: id })
      return
    }

    setSubscriptions((prev) => prev.map((sub) => (sub.id === id ? { ...sub, status: 'active' } : sub)))
    appendLog('Resumed subscription', `Subscription ${id} was resumed locally.`, 'success')
  }

  const handleTopUp = async (id: string, amount: number) => {
    if (mode === 'live') {
      await callLiveAction({ action: 'topUp', streamId: id, amount: String(amount) })
      return
    }

    setSubscriptions((prev) =>
      prev.map((sub) => (sub.id === id ? { ...sub, deposit: sub.deposit + amount } : sub)),
    )
    appendLog('Topped up subscription', `Added ${amount} to subscription ${id}.`, 'success')
  }

  const handleCreateSubscription = async () => {
    if (!newSub.serviceName || !newSub.subscriber || !newSub.flowRate || !newSub.deposit) {
      return
    }

    if (mode === 'live') {
      await callLiveAction({
        action: 'create',
        serviceName: newSub.serviceName,
        subscriber: newSub.subscriber,
        flowRate: newSub.flowRate,
        deposit: newSub.deposit,
      })
      setNewSub({ serviceName: '', subscriber: '', flowRate: '', deposit: '' })
      setShowCreate(false)
      return
    }

    const flowRate = Number.parseFloat(newSub.flowRate)
    const deposit = Number.parseFloat(newSub.deposit)
    setSubscriptions((prev) => [
      ...prev,
      {
        id: `sub-${Date.now()}`,
        streamId: `sub-${Date.now()}`,
        serviceName: newSub.serviceName,
        subscriber: newSub.subscriber,
        provider: defaultDemoState.provider,
        flowRate,
        deposit,
        status: 'active',
        startDate: new Date().toISOString().split('T')[0],
        nextBilling: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        asset: defaultDemoState.asset,
      },
    ])
    setStats((prev) => ({
      ...prev,
      totalSubscribers: prev.totalSubscribers + 1,
      activeStreams: prev.activeStreams + 1,
      monthlyRevenue: prev.monthlyRevenue + flowRate * 720,
    }))
    setNewSub({ serviceName: '', subscriber: '', flowRate: '', deposit: '' })
    setShowCreate(false)
    appendLog(
      'Created subscription',
      `Added ${newSub.serviceName} for ${newSub.subscriber} with a ${newSub.flowRate}/hr rate.`,
      'success',
    )
  }

  const warningThreshold = 1
  const activeSubscriptions = subscriptions.filter((subscription) => subscription.status === 'active')

  return (
    <div className="min-h-screen">
      <header className="border-b border-[var(--of-border)]/80 bg-white/80 backdrop-blur">
        <div className="of-shell py-5">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <Image
                src="/logo.png"
                alt="OpenFluid"
                width={1207}
                height={768}
                className="h-10 w-auto shrink-0"
                priority
              />
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.32em] text-[var(--of-green)]">
                  OpenFluid
                </p>
                <h1 className="mt-1 text-3xl font-semibold tracking-[-0.04em] md:text-4xl">
                  Subscription Demo
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--of-muted)]">
                  StreamAgreement-backed SaaS subscriptions with live Canton state when configured,
                  and a local fallback when not.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className={pillClass}>{mode === 'live' ? 'Live Canton mode' : 'Local demo mode'}</span>
              <button onClick={() => void handleRefresh()} className={secondaryButton}>
                Refresh
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="of-shell py-8 lg:py-10">
        <section className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,.85fr)]">
          <div className={`${shellCard} min-w-0 p-8 lg:p-10`}>
            <div className="flex flex-wrap gap-3">
              <span className={pillClass}>StreamAgreement demo</span>
              <span className={chipClass}>OpenFluid subscriptions</span>
            </div>

            <h2 className="mt-6 max-w-xl text-4xl font-light tracking-[-0.05em] md:text-5xl">
              Billing that follows active stream state.
            </h2>

            <p className="mt-4 max-w-2xl text-lg leading-8 text-[var(--of-muted)]">
              Access stays aligned with the live subscription state, so product teams can focus on
              billing rules instead of rebuilding the flow logic.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <button
                onClick={() => setActiveTab('subscriber')}
                className={activeTab === 'subscriber' ? primaryButton : secondaryButton}
              >
                Subscriber view
              </button>
              <button
                onClick={() => setActiveTab('provider')}
                className={activeTab === 'provider' ? primaryButton : secondaryButton}
              >
                Provider view
              </button>
              <button onClick={() => void handleRefresh()} className={secondaryButton}>
                Refresh state
              </button>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Total subscribers" value={stats.totalSubscribers} />
              <StatCard label="Active streams" value={stats.activeStreams} accent />
              <StatCard
                label="Monthly revenue"
                value={`$${stats.monthlyRevenue.toLocaleString()}`}
                note="Based on the current stream set."
              />
              <StatCard
                label="Revenue change"
                value={`+${stats.revenueChange}%`}
                accent
                note="Compared to the previous snapshot."
              />
            </div>
          </div>

          <div className={`${shellCard} min-w-0 p-8 lg:p-10`}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">
                  OpenFluid flow
                </p>
                <h3 className="mt-2 text-2xl font-semibold tracking-[-0.03em]">
                  Example subscription state
                </h3>
              </div>
              <span className="of-chip">
                {mode === 'live' ? 'Live Canton data' : 'Local demo data'}
              </span>
            </div>

            <p
              className="mt-4 break-all whitespace-normal text-sm leading-6 text-[var(--of-muted)]"
              style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
            >
              {statusMessage}
            </p>

            <div className="mt-6 space-y-3">
              <LifecycleStep
                index="01"
                title="Create"
                description="Set the service, subscriber, rate, and deposit."
              />
              <LifecycleStep
                index="02"
                title="Run"
                description="The stream stays active while the deposit has room."
              />
              <LifecycleStep
                index="03"
                title="Pause or resume"
                description="Operators can halt access or resume billing with one action."
              />
              <LifecycleStep
                index="04"
                title="Top up or cancel"
                description="Keep the stream funded or close it cleanly."
              />
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <KeyValue label="Subscriber" value={subscriberParty} />
              <KeyValue label="Provider" value={providerParty} />
              <KeyValue label="Asset" value={asset} />
            </div>

            {balance && (
              <div className="mt-6 rounded-[28px] border border-[var(--of-border)] bg-[var(--of-canvas-alt)] p-5">
                <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">
                  Indexer balance snapshot
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <KeyValue label="Settled" value={balance.settled} />
                  <KeyValue label="Realtime" value={balance.realtime} />
                  <KeyValue label="Flow rate" value={balance.flowRate} />
                  <KeyValue label="Last settled" value={balance.lastSettled} />
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className={`${shellCard} p-6 lg:p-8`}>
            {activeTab === 'subscriber' ? (
              <div className="space-y-8">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">
                      Subscriber workspace
                    </p>
                    <h3 className="mt-2 text-2xl font-semibold tracking-[-0.03em]">
                      Your subscriptions
                    </h3>
                    <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--of-muted)]">
                      These records stay in sync with the current stream state.
                    </p>
                  </div>
                  <button onClick={() => setShowCreate(true)} className={primaryButton}>
                    New Subscription
                  </button>
                </div>

                <div className="space-y-4">
                  {subscriptions.map((sub) => (
                    <div
                      key={sub.id}
                      className="rounded-[28px] border border-[var(--of-border)] bg-[var(--of-canvas-alt)] p-5"
                    >
                      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                        <div className="min-w-0">
                          <p
                            className="break-all whitespace-normal text-lg font-semibold text-[var(--of-text)]"
                            style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                          >
                            {sub.serviceName}
                          </p>
                          <p
                            className="mt-1 break-all whitespace-normal text-sm text-[var(--of-muted)]"
                            style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                          >
                            Provider: {sub.provider}
                          </p>
                          <p className="text-xs uppercase tracking-[0.28em] text-[var(--of-muted)]">
                            Asset {sub.asset}
                          </p>
                        </div>
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-sm font-medium ${
                            sub.status === 'active'
                              ? 'bg-[rgba(0,143,85,0.12)] text-[var(--of-green)]'
                              : sub.status === 'paused'
                                ? 'bg-amber-100 text-amber-700'
                                : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {sub.status.charAt(0).toUpperCase() + sub.status.slice(1)}
                        </span>
                      </div>

                      <div className="mt-4 grid gap-4 sm:grid-cols-3">
                        <KeyValue label="Flow rate" value={`${sub.flowRate}/hr`} />
                        <KeyValue
                          label="Deposit"
                          value={sub.deposit < warningThreshold ? `${sub.deposit.toFixed(2)} low` : sub.deposit.toFixed(2)}
                        />
                        <KeyValue label="Next billing" value={sub.nextBilling} />
                      </div>

                      {sub.status !== 'cancelled' && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          {sub.status === 'active' ? (
                            <button onClick={() => void handlePause(sub.id)} className={secondaryButton}>
                              Pause
                            </button>
                          ) : (
                            <button onClick={() => void handleResume(sub.id)} className={secondaryButton}>
                              Resume
                            </button>
                          )}
                          <button onClick={() => void handleTopUp(sub.id, 50)} className={primaryButton}>
                            Top Up
                          </button>
                          <button
                            onClick={() => void handleCancel(sub.id)}
                            className="of-btn-secondary border-rose-200 bg-white text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-8">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">
                      Provider workspace
                    </p>
                    <h3 className="mt-2 text-2xl font-semibold tracking-[-0.03em]">
                      Revenue overview
                    </h3>
                    <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--of-muted)]">
                      The provider sees the same StreamAgreement set from the other side.
                    </p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard label="Total subscribers" value={stats.totalSubscribers} />
                  <StatCard label="Active streams" value={stats.activeStreams} accent />
                  <StatCard
                    label="Monthly revenue"
                    value={`$${stats.monthlyRevenue.toLocaleString()}`}
                    note="Rolling monthly view."
                  />
                  <StatCard label="Revenue change" value={`+${stats.revenueChange}%`} accent />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-lg font-semibold tracking-[-0.03em]">All subscribers</h4>
                    <span className={chipClass}>Live view of the contract set</span>
                  </div>
                  <div className="mt-4 overflow-hidden rounded-[28px] border border-[var(--of-border)] bg-white">
                    <table className="w-full table-fixed text-left">
                      <thead className="bg-[var(--of-canvas-alt)]">
                        <tr className="text-xs uppercase tracking-[0.28em] text-[var(--of-muted)]">
                          <th className="py-4 px-4 font-medium">Service</th>
                          <th className="py-4 px-4 font-medium">Subscriber</th>
                          <th className="py-4 px-4 font-medium">Rate</th>
                          <th className="py-4 px-4 font-medium">Status</th>
                          <th className="py-4 px-4 font-medium">Started</th>
                        </tr>
                      </thead>
                      <tbody>
                        {subscriptions.map((sub) => (
                          <tr key={sub.id} className="border-t border-[var(--of-border)] text-sm">
                            <td
                              className="py-3 px-4 align-top break-all whitespace-normal font-medium text-[var(--of-text)]"
                              style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                            >
                              {sub.serviceName}
                            </td>
                            <td
                              className="py-3 px-4 align-top break-all whitespace-normal text-[var(--of-muted)]"
                              style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                            >
                              {sub.subscriber}
                            </td>
                            <td className="py-3 px-4 align-top break-all whitespace-normal text-[var(--of-muted)]">
                              {sub.flowRate}/hr
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`rounded-full px-3 py-1 text-xs font-medium ${
                                  sub.status === 'active'
                                    ? 'bg-[rgba(0,143,85,0.12)] text-[var(--of-green)]'
                                    : sub.status === 'paused'
                                      ? 'bg-amber-100 text-amber-700'
                                      : 'bg-rose-100 text-rose-700'
                                }`}
                              >
                                {sub.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 align-top break-all whitespace-normal text-[var(--of-muted)]">
                              {sub.startDate}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

          </div>

          <aside className="space-y-6">
            <div className={`${softCard} p-6`}>
              <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">State</p>
              <div className="mt-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-lg font-semibold tracking-[-0.03em]">
                    {mode === 'live' ? 'Live Canton mode' : 'Local demo mode'}
                  </p>
                  <p
                    className="mt-1 break-all whitespace-normal text-sm leading-6 text-[var(--of-muted)]"
                    style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                  >
                    {statusMessage}
                  </p>
                </div>
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                    mode === 'live'
                      ? 'bg-[rgba(0,143,85,0.12)] text-[var(--of-green)]'
                      : 'bg-[rgba(164,255,49,0.16)] text-[#6b8b21]'
                  }`}
                >
                  <span className="text-lg font-semibold">•</span>
                </div>
              </div>
            </div>

            <div className={`${shellCard} p-6`}>
              <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">Stream health</p>
              <div className="mt-4 space-y-3">
                <KeyValue label="Subscriber" value={subscriberParty} />
                <KeyValue label="Provider" value={providerParty} />
                <KeyValue label="Active streams" value={`${activeSubscriptions.length}`} />
                <KeyValue label="Low deposits" value={`${subscriptions.filter((sub) => sub.deposit < warningThreshold).length}`} />
              </div>
            </div>
          </aside>
        </section>

        <section className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <ActivityLog entries={logs} />

          <div className={`${softCard} p-6`}>
            <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">Lifecycle</p>
            <div className="mt-4 space-y-3">
              <LifecycleStep index="01" title="Create" description="Set the service, rate, subscriber, and deposit." />
              <LifecycleStep index="02" title="Run" description="Access stays active while the stream is healthy." />
              <LifecycleStep index="03" title="Pause or resume" description="Toggle access without changing the contract shape." />
              <LifecycleStep index="04" title="Top up or cancel" description="Maintain the stream or close it cleanly." />
            </div>
          </div>
        </section>
      </main>

      {showCreate && (
        <ModalShell
          title="New Subscription"
          description="Create a live StreamAgreement through the SDK, or use the local demo state."
        >
          <p className="mt-2 text-sm text-[var(--of-muted)]">
            Use a unique service name if you want to create multiple subscriptions in live mode.
          </p>
          <div className="mt-5 space-y-4">
            <Field label="Service Name">
              <input
                type="text"
                value={newSub.serviceName}
                onChange={(event) => setNewSub({ ...newSub, serviceName: event.target.value })}
                className="of-input"
                placeholder="Pro API Access"
              />
            </Field>
            <Field label="Subscriber">
              <input
                type="text"
                value={newSub.subscriber}
                onChange={(event) => setNewSub({ ...newSub, subscriber: event.target.value })}
                className="of-input"
                placeholder="Acme Corp"
              />
            </Field>
            <Field label="Flow Rate (tokens/hr)">
              <input
                type="number"
                value={newSub.flowRate}
                onChange={(event) => setNewSub({ ...newSub, flowRate: event.target.value })}
                className="of-input"
                placeholder="10"
              />
            </Field>
            <Field label="Deposit">
              <input
                type="number"
                value={newSub.deposit}
                onChange={(event) => setNewSub({ ...newSub, deposit: event.target.value })}
                className="of-input"
                placeholder="100"
              />
            </Field>
          </div>
          <div className="mt-6 flex gap-3">
            <button
              onClick={() => setShowCreate(false)}
              className={secondaryButton}
            >
              Cancel
            </button>
            <button
              onClick={() => void handleCreateSubscription()}
              className={primaryButton}
            >
              Create
            </button>
          </div>
        </ModalShell>
      )}
    </div>
  )
}

function Field({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-[var(--of-text)]">{label}</label>
      {children}
    </div>
  )
}

function ModalShell({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(15,44,34,0.18)] px-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-[32px] border border-[var(--of-border)] bg-white p-6 shadow-[0_30px_80px_rgba(8,62,42,0.16)]">
        <h3 className="text-xl font-semibold tracking-[-0.03em] text-[var(--of-text)]">{title}</h3>
        <p className="mt-2 text-sm leading-6 text-[var(--of-muted)]">{description}</p>
        {children}
      </div>
    </div>
  )
}
