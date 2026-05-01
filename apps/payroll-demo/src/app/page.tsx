'use client'

import Image from 'next/image'
import { useEffect, useMemo, useState } from 'react'
import {
  defaultPayrollState,
  type AddMemberForm,
  type CreatePoolForm,
  type PayrollDemoState,
  type PayrollMember,
  type PayrollPool,
  type UpdateFlowForm,
} from '@/lib/payroll-data'

const liveEndpoint = '/api/payroll-demo'

const shellCard = 'of-surface'
const softCard = 'of-surface-soft'
const pillClass = 'of-pill'
const chipClass = 'of-chip'
const primaryButton = 'of-btn-primary'
const secondaryButton = 'of-btn-secondary'

function deriveMockState(): PayrollDemoState {
  return defaultPayrollState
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
    <div className={`${shellCard} min-w-0 h-full p-6 lg:p-8`}>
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

export default function PayrollDemo() {
  const [mode, setMode] = useState<'mock' | 'live'>('mock')
  const [activeTab, setActiveTab] = useState<'employer' | 'employee'>('employer')
  const [pool, setPool] = useState<PayrollPool>(defaultPayrollState.pool)
  const [summary, setSummary] = useState(defaultPayrollState.summary)
  const [currentParty, setCurrentParty] = useState(defaultPayrollState.currentParty)
  const [message, setMessage] = useState(defaultPayrollState.message ?? 'Local payroll demo mode')
  const [logs, setLogs] = useState<ActivityEntry[]>([
    {
      id: 'init',
      title: 'Demo ready',
      detail: 'Loading payroll state and waiting for a live or local Canton response.',
      tone: 'info',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ])
  const [showCreate, setShowCreate] = useState(false)
  const [showAddMember, setShowAddMember] = useState(false)
  const [showUpdateFlow, setShowUpdateFlow] = useState(false)
  const [createForm, setCreateForm] = useState<CreatePoolForm>({
    asset: 'USDC',
    flowRatePerSecond: '0.000000000000000000',
    adminTokenCid: '',
  })
  const [addMemberForm, setAddMemberForm] = useState<AddMemberForm>({
    memberParty: '',
    units: '',
    memberTokenCid: '',
  })
  const [updateFlowForm, setUpdateFlowForm] = useState<UpdateFlowForm>({
    newFlowRate: '100',
  })

  const memberForCurrentParty = useMemo(
    () => pool.members.find((member) => member.member === currentParty) ?? null,
    [pool.members, currentParty],
  )

  const appendLog = (title: string, detail: string, tone: ActivityTone = 'info') => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    setLogs((prev) => [{ id, title, detail, tone, time }, ...prev].slice(0, 6))
  }

  const syncState = async () => {
    try {
      const response = await fetch(liveEndpoint, { cache: 'no-store' })
      if (!response.ok) {
        throw new Error('Live payroll demo is not configured')
      }

      const state = (await response.json()) as PayrollDemoState
      if (!state.live) {
        throw new Error(state.message ?? 'Live payroll demo is not configured')
      }

      setMode('live')
      setPool(state.pool)
      setSummary(state.summary)
      setCurrentParty(state.currentParty)
      setMessage(state.message ?? `Live payroll pool loaded for ${state.currentParty}`)
      appendLog('Synced live payroll state', state.message ?? 'Loaded live Canton data.', 'success')
      return true
    } catch {
      const fallback = deriveMockState()
      setMode('mock')
      setPool(fallback.pool)
      setSummary(fallback.summary)
      setCurrentParty(fallback.currentParty)
      setMessage(fallback.message ?? 'Local payroll demo mode')
      appendLog('Using local payroll state', 'Live Canton data was not available, so the demo fell back to the seeded local state.')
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
      setPool((prev) => ({
        ...prev,
        members: prev.members.map((member) => ({
          ...member,
          accrued: member.accrued + member.units * 0.001,
        })),
      }))
    }, 1000)

    return () => clearInterval(interval)
  }, [mode])

  const postAction = async (body: Record<string, unknown>) => {
    const response = await fetch(liveEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { error?: string } | null
      throw new Error(payload?.error ?? 'Unable to update payroll state')
    }

    const state = (await response.json()) as PayrollDemoState
    setMode('live')
    setPool(state.pool)
    setSummary(state.summary)
    setCurrentParty(state.currentParty)
    setMessage(state.message ?? 'Live payroll state updated')
    appendLog('Applied payroll action', state.message ?? 'The payroll state changed on Canton.', 'success')
  }

  const refresh = async () => {
    if (mode === 'live') {
      await syncState()
      return
    }

    const fallback = deriveMockState()
    setPool(fallback.pool)
    setSummary(fallback.summary)
    setCurrentParty(fallback.currentParty)
    setMessage(fallback.message ?? 'Local payroll demo mode')
    appendLog('Refreshed local payroll state', 'The demo state was reset to the seeded fallback data.')
  }

  const handleCreatePool = async () => {
    if (!createForm.asset || !createForm.flowRatePerSecond || !createForm.adminTokenCid) {
      return
    }

    if (mode === 'live') {
      await postAction({ action: 'create', form: createForm })
    } else {
      const nextPool: PayrollPool = {
        ...pool,
        id: `pool-${Date.now()}`,
        name: `${createForm.asset} Payroll Pool`,
        asset: createForm.asset,
        totalFlowRate: Number.parseFloat(createForm.flowRatePerSecond) * 3600,
        members: [],
      }
      setPool(nextPool)
      setSummary({
        totalEmployees: 0,
        activeMembers: 0,
        payrollPerMonth: nextPool.totalFlowRate * 720,
        reserveBuffer: 0,
      })
      setMessage(`Local payroll pool created for ${createForm.asset}`)
      appendLog('Created payroll pool', `Pool ${nextPool.id} was created for ${createForm.asset}.`, 'success')
    }

    setCreateForm({ asset: 'USDC', flowRatePerSecond: '0.000000000000000000', adminTokenCid: '' })
    setShowCreate(false)
  }

  const handleAddMember = async () => {
    if (!addMemberForm.memberParty || !addMemberForm.units || !addMemberForm.memberTokenCid) {
      return
    }

    if (mode === 'live') {
      await postAction({ action: 'add-member', poolId: pool.id, form: addMemberForm })
    } else {
      const units = Number.parseFloat(addMemberForm.units)
      const nextMember: PayrollMember = {
        id: `${pool.members.length + 1}`,
        member: addMemberForm.memberParty,
        units,
        accrued: 0,
        lastClaimed: 'Never',
      }

      const nextPool = {
        ...pool,
        totalUnits: pool.totalUnits + units,
        members: [...pool.members, nextMember],
      }

      setPool(nextPool)
      setSummary({
        totalEmployees: nextPool.members.length,
        activeMembers: nextPool.members.length,
        payrollPerMonth: nextPool.totalFlowRate * 720,
        reserveBuffer: nextPool.members.reduce((sum, member) => sum + member.accrued, 0),
      })
      setMessage(`Added ${addMemberForm.memberParty} to the local payroll pool`)
      appendLog('Added payroll member', `${addMemberForm.memberParty} joined with ${units} units.`, 'success')
    }

    setAddMemberForm({ memberParty: '', units: '', memberTokenCid: '' })
    setShowAddMember(false)
  }

  const handleUpdateFlow = async () => {
    if (!updateFlowForm.newFlowRate) {
      return
    }

    if (mode === 'live') {
      await postAction({ action: 'update-flow', poolId: pool.id, form: updateFlowForm })
    } else {
      const nextRate = Number.parseFloat(updateFlowForm.newFlowRate)
      const nextPool = { ...pool, totalFlowRate: nextRate }
      setPool(nextPool)
      setSummary({
        ...summary,
        payrollPerMonth: nextRate * 720,
      })
      setMessage(`Local payroll flow rate updated to ${updateFlowForm.newFlowRate}`)
      appendLog('Updated flow rate', `Payroll rate changed to ${updateFlowForm.newFlowRate}.`, 'success')
    }

    setShowUpdateFlow(false)
  }

  const handleClaim = async () => {
    if (mode === 'live') {
      await postAction({ action: 'claim', poolId: pool.id })
      return
    }

    if (!memberForCurrentParty) {
      return
    }

    setPool((prev) => ({
      ...prev,
      members: prev.members.map((member) =>
        member.member === currentParty
          ? { ...member, accrued: 0, lastClaimed: new Date().toLocaleString() }
          : member,
      ),
    }))
    setMessage(`Local claim processed for ${currentParty}`)
    appendLog('Claim submitted', `${currentParty} claimed the accrued payroll balance.`, 'success')
  }

  const handleRemoveMember = async (memberParty: string) => {
    if (mode === 'live') {
      await postAction({ action: 'remove-member', poolId: pool.id, memberParty })
      return
    }

    const nextMembers = pool.members.filter((member) => member.member !== memberParty)
    const removed = pool.members.find((member) => member.member === memberParty)
    setPool((prev) => ({
      ...prev,
      totalUnits: Math.max(0, prev.totalUnits - (removed?.units ?? 0)),
      members: nextMembers,
    }))
    setSummary({
      totalEmployees: nextMembers.length,
      activeMembers: nextMembers.length,
      payrollPerMonth: pool.totalFlowRate * 720,
      reserveBuffer: nextMembers.reduce((sum, member) => sum + member.accrued, 0),
    })
    setMessage(`Removed ${memberParty} from the local payroll pool`)
    appendLog('Removed payroll member', `${memberParty} was removed from the pool.`, 'warning')
  }

  const handleClosePool = async () => {
    if (mode === 'live') {
      await postAction({ action: 'close', poolId: pool.id })
      return
    }

    setPool((prev) => ({ ...prev, status: 'completed' }))
    setMessage('Local payroll pool closed')
    appendLog('Closed payroll pool', 'The pool was marked completed and no longer streams.', 'warning')
  }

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
                  Payroll Demo
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--of-muted)]">
                  DistributionPool-powered payroll that accrues continuously and settles on Canton.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <span className={pillClass}>{mode === 'live' ? 'Live Canton mode' : 'Local demo mode'}</span>
              <button onClick={() => void refresh()} className={secondaryButton}>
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
              <span className={pillClass}>DistributionPool demo</span>
              <span className={chipClass}>OpenFluid payroll</span>
            </div>

            <h2 className="mt-6 max-w-xl text-4xl font-light tracking-[-0.05em] md:text-5xl">
              Payroll that stays aligned with one stream state.
            </h2>

            <p className="mt-4 max-w-2xl text-lg leading-8 text-[var(--of-muted)]">
              One pool, one read model, and one set of lifecycle actions for employer and employee
              views.
            </p>

            <div className="mt-7 flex flex-wrap gap-3">
              <button
                onClick={() => setActiveTab('employer')}
                className={activeTab === 'employer' ? primaryButton : secondaryButton}
              >
                Employer view
              </button>
              <button
                onClick={() => setActiveTab('employee')}
                className={activeTab === 'employee' ? primaryButton : secondaryButton}
              >
                Employee view
              </button>
              <button onClick={() => void refresh()} className={secondaryButton}>
                Refresh state
              </button>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Total employees" value={summary.totalEmployees} />
              <StatCard label="Active members" value={summary.activeMembers} accent />
              <StatCard
                label="Monthly payroll"
                value={`$${formatMoney(summary.payrollPerMonth)}`}
                note="Based on the current stream rate."
              />
              <StatCard
                label="Reserve buffer"
                value={`$${formatMoney(summary.reserveBuffer)}`}
                accent
                note="Accrued value waiting to be claimed."
              />
            </div>
          </div>

          <div className={`${shellCard} min-w-0 p-8 lg:p-10`}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">OpenFluid flow</p>
                <h3 className="mt-2 text-2xl font-semibold tracking-[-0.03em]">
                  Example stream state
                </h3>
              </div>
              <span className="of-chip">
                {pool.status === 'active' ? 'Stream active' : pool.status === 'paused' ? 'Stream paused' : 'Pool closed'}
              </span>
            </div>

            <p className="mt-4 text-sm leading-6 text-[var(--of-muted)]">{message}</p>

            <div className="mt-6 space-y-3">
              <LifecycleStep
                index="01"
                title="Create pool"
                description="Set the asset, stream rate, and operator controls once."
              />
              <LifecycleStep
                index="02"
                title="Add members"
                description="Assign units so each employee accrues from the same pool."
              />
              <LifecycleStep
                index="03"
                title="Adjust flow"
                description="Update the rate without rebuilding the payroll surface."
              />
              <LifecycleStep
                index="04"
                title="Claim or close"
                description="Move accrued value or end the pool cleanly."
              />
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <KeyValue label="Pool" value={pool.name} />
              <KeyValue label="Flow rate" value={`${pool.totalFlowRate.toFixed(2)} / hr`} />
              <KeyValue label="Status" value={pool.status} />
            </div>
          </div>
        </section>

        <section className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className={`${shellCard} min-w-0 p-6 lg:p-8`}>
            {activeTab === 'employer' ? (
              <div className="space-y-8">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">
                      Employer workspace
                    </p>
                    <h3 className="mt-2 text-2xl font-semibold tracking-[-0.03em]">
                      Payroll pool overview
                    </h3>
                    <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--of-muted)]">
                      Manage the pool, add members, and adjust the stream rate.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setShowCreate(true)}
                      className={primaryButton}
                    >
                      New Pool
                    </button>
                    <button
                      onClick={() => setShowAddMember(true)}
                      className={secondaryButton}
                    >
                      Add Member
                    </button>
                    <button
                      onClick={() => setShowUpdateFlow(true)}
                      className={secondaryButton}
                    >
                      Update Flow
                    </button>
                    <button
                      onClick={() => void handleClosePool()}
                      className="of-btn-secondary border-rose-200 bg-white text-rose-600 hover:border-rose-300 hover:bg-rose-50"
                    >
                      Close Pool
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <KeyValue label="Pool" value={`${pool.name} · ${pool.id}`} />
                  <KeyValue label="Flow rate" value={`${pool.totalFlowRate.toFixed(2)} / hr · ${pool.asset}`} />
                  <KeyValue label="Operator" value={`${pool.operator} · ${pool.status}`} />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-lg font-semibold tracking-[-0.03em]">Members</h4>
                    <span className={chipClass}>{pool.members.length} tracked</span>
                  </div>

                  <div className="mt-4 space-y-3">
                    {pool.members.map((member) => (
                      <div
                        key={member.id}
                        className="rounded-[26px] border border-[var(--of-border)] bg-[var(--of-canvas-alt)] p-4"
                      >
                        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
                          <div className="min-w-0">
                            <p
                              className="break-all whitespace-normal text-lg font-semibold leading-7 text-[var(--of-text)]"
                              style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                            >
                              {member.member}
                            </p>
                            <p
                              className="mt-1 break-all whitespace-normal text-sm leading-6 text-[var(--of-muted)]"
                              style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                            >
                              Units {member.units} · Last claimed {member.lastClaimed}
                            </p>
                          </div>
                          <div className="justify-self-start text-left md:justify-self-end md:text-right">
                            <p className="text-xs uppercase tracking-[0.28em] text-[var(--of-muted)]">Accrued</p>
                            <p className="mt-2 text-xl font-semibold text-[var(--of-green)]">
                              ${formatMoney(member.accrued)}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-2">
                          <button onClick={() => void handleClaim()} className={primaryButton}>
                            Claim as current party
                          </button>
                          <button onClick={() => void handleRemoveMember(member.member)} className={secondaryButton}>
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-8">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">
                      Employee workspace
                    </p>
                    <h3 className="mt-2 text-2xl font-semibold tracking-[-0.03em]">
                      Your payroll position
                    </h3>
                    <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--of-muted)]">
                      See the same pool state the employer sees, but from the current party.
                    </p>
                  </div>
                  <button onClick={() => void handleClaim()} className={primaryButton}>
                    Claim accrued payroll
                  </button>
                </div>

                {memberForCurrentParty ? (
                  <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
                    <div className="rounded-[28px] border border-[var(--of-border)] bg-white p-6">
                      <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">
                        Current party
                      </p>
                      <p
                        className="mt-2 break-all whitespace-normal text-2xl font-semibold tracking-[-0.03em]"
                        style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                      >
                        {memberForCurrentParty.member}
                      </p>
                      <div className="mt-6 grid gap-4 sm:grid-cols-3">
                        <KeyValue label="Units" value={`${memberForCurrentParty.units}`} />
                        <KeyValue label="Last claimed" value={memberForCurrentParty.lastClaimed} />
                        <KeyValue
                          label="Accrued"
                          value={`$${formatMoney(memberForCurrentParty.accrued)}`}
                        />
                      </div>
                      <div className="mt-6 rounded-[24px] border border-[var(--of-border)] bg-[var(--of-canvas-alt)] p-4">
                        <p className="text-sm leading-6 text-[var(--of-muted)]">
                          Claiming resets the accrued amount for this party while the pool keeps
                          streaming.
                        </p>
                      </div>
                    </div>

                    <div className={`${softCard} min-w-0 p-5`}>
                      <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">
                        Quick snapshot
                      </p>
                      <div className="mt-4 space-y-3">
                        <KeyValue label="Pool" value={pool.name} />
                        <KeyValue label="Status" value={pool.status} />
                        <KeyValue label="Message" value={message} />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    className="rounded-[28px] border border-[var(--of-border)] bg-[var(--of-canvas-alt)] p-6 text-[var(--of-muted)]"
                    style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                  >
                    Current party {currentParty} is not a member of this pool.
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h4 className="text-lg font-semibold tracking-[-0.03em]">All members</h4>
                    <span className={chipClass}>Read-only view for the current party</span>
                  </div>
                  <div className="mt-4 overflow-hidden rounded-[28px] border border-[var(--of-border)] bg-white">
                    <table className="w-full table-fixed text-left">
                      <thead className="bg-[var(--of-canvas-alt)]">
                        <tr className="text-xs uppercase tracking-[0.28em] text-[var(--of-muted)]">
                          <th className="py-4 px-4 font-medium">Member</th>
                          <th className="py-4 px-4 font-medium">Units</th>
                          <th className="py-4 px-4 font-medium">Accrued</th>
                          <th className="py-4 px-4 font-medium">Last claimed</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pool.members.map((member) => (
                          <tr key={member.id} className="border-t border-[var(--of-border)] text-sm">
                            <td
                              className="py-3 px-4 align-top break-all whitespace-normal font-medium text-[var(--of-text)]"
                              style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                            >
                              {member.member}
                            </td>
                            <td className="py-3 px-4 align-top break-all whitespace-normal text-[var(--of-muted)]">
                              {member.units}
                            </td>
                            <td className="py-3 px-4 align-top break-all whitespace-normal font-medium text-[var(--of-green)]">
                              ${formatMoney(member.accrued)}
                            </td>
                            <td
                              className="py-3 px-4 align-top break-all whitespace-normal text-[var(--of-muted)]"
                              style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}
                            >
                              {member.lastClaimed}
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
            <div className={`${softCard} min-w-0 p-6`}>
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
                    {message}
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

            <div className={`${shellCard} min-w-0 p-6`}>
              <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">Pool details</p>
              <div className="mt-4 grid gap-3">
                <KeyValue label="Pool ID" value={pool.id} />
                <KeyValue label="Admin" value={pool.admin} />
                <KeyValue label="Operator" value={pool.operator} />
                <KeyValue label="Asset" value={pool.asset} />
              </div>
            </div>

          </aside>
        </section>

        <section className="mt-8 grid items-start gap-6 xl:grid-cols-[minmax(0,1.42fr)_minmax(320px,.58fr)]">
          <ActivityLog entries={logs} />

          <div className={`${shellCard} min-w-0 h-full p-6 lg:p-8`}>
            <p className="text-xs uppercase tracking-[0.32em] text-[var(--of-muted)]">Lifecycle</p>
            <div className="mt-4 space-y-3">
              <LifecycleStep
                index="01"
                title="Create"
                description="Define the pool, asset, and operator control once."
              />
              <LifecycleStep
                index="02"
                title="Distribute"
                description="Members accrue continuously from the shared flow."
              />
              <LifecycleStep
                index="03"
                title="Claim"
                description="Members settle their accrued payroll at any time."
              />
              <LifecycleStep
                index="04"
                title="Close"
                description="The pool can end cleanly when the work is done."
              />
            </div>
          </div>
        </section>
      </main>

      {showCreate && (
        <ModalShell title="New Payroll Pool" description="Create a live DistributionPool or a local demo pool. The admin token cid is required for live mode.">
          <div className="mt-5 space-y-4">
            <Field label="Asset">
              <input
                type="text"
                value={createForm.asset}
                onChange={(event) => setCreateForm({ ...createForm, asset: event.target.value })}
                className="of-input"
                placeholder="USDC"
              />
            </Field>
            <Field label="Flow Rate Per Second">
              <input
                type="number"
                value={createForm.flowRatePerSecond}
                onChange={(event) =>
                  setCreateForm({ ...createForm, flowRatePerSecond: event.target.value })
                }
                className="of-input"
                placeholder="0.000000000000000000"
              />
            </Field>
            <Field label="Admin Token CID">
              <input
                type="text"
                value={createForm.adminTokenCid}
                onChange={(event) =>
                  setCreateForm({ ...createForm, adminTokenCid: event.target.value })
                }
                className="of-input"
                placeholder="Contract id of the payroll admin token"
              />
            </Field>
          </div>
          <div className="mt-6 flex gap-3">
            <button onClick={() => setShowCreate(false)} className={secondaryButton}>
              Cancel
            </button>
            <button onClick={() => void handleCreatePool()} className={primaryButton}>
              Create
            </button>
          </div>
        </ModalShell>
      )}

      {showAddMember && (
        <ModalShell title="Add Member" description="Add a member to the current payroll pool. Live mode needs a member token cid.">
          <div className="mt-5 space-y-4">
            <Field label="Member Party">
              <input
                type="text"
                value={addMemberForm.memberParty}
                onChange={(event) =>
                  setAddMemberForm({ ...addMemberForm, memberParty: event.target.value })
                }
                className="of-input"
                placeholder="Alice Chen"
              />
            </Field>
            <Field label="Units">
              <input
                type="number"
                value={addMemberForm.units}
                onChange={(event) => setAddMemberForm({ ...addMemberForm, units: event.target.value })}
                className="of-input"
                placeholder="100"
              />
            </Field>
            <Field label="Member Token CID">
              <input
                type="text"
                value={addMemberForm.memberTokenCid}
                onChange={(event) =>
                  setAddMemberForm({ ...addMemberForm, memberTokenCid: event.target.value })
                }
                className="of-input"
                placeholder="Contract id of the member token"
              />
            </Field>
          </div>
          <div className="mt-6 flex gap-3">
            <button onClick={() => setShowAddMember(false)} className={secondaryButton}>
              Cancel
            </button>
            <button onClick={() => void handleAddMember()} className={primaryButton}>
              Add
            </button>
          </div>
        </ModalShell>
      )}

      {showUpdateFlow && (
        <ModalShell title="Update Flow Rate" description="Change the employer control plane for the payroll pool.">
          <div className="mt-5">
            <Field label="New Flow Rate">
              <input
                type="number"
                value={updateFlowForm.newFlowRate}
                onChange={(event) => setUpdateFlowForm({ newFlowRate: event.target.value })}
                className="of-input"
                placeholder="100"
              />
            </Field>
          </div>
          <div className="mt-6 flex gap-3">
            <button onClick={() => setShowUpdateFlow(false)} className={secondaryButton}>
              Cancel
            </button>
            <button onClick={() => void handleUpdateFlow()} className={primaryButton}>
              Update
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
