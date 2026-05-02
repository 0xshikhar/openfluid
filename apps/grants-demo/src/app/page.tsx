'use client'

import { useEffect, useState } from 'react'

interface Milestone {
  id: string
  title: string
  amount: number
  status: 'pending' | 'submitted' | 'approved' | 'rejected'
  dueDate: string
  submittedDate?: string
  description: string
}

interface Grant {
  id: string
  title: string
  grantor: string
  grantee: string
  totalAmount: number
  releasedAmount: number
  startDate: string
  cliffTime: string
  vestingEnd: string
  status: 'active' | 'completed' | 'cancelled'
  milestones: Milestone[]
}

const mockGrants: Grant[] = [
  {
    id: 'grant-001',
    title: 'DeFi Protocol Development',
    grantor: 'OpenFluid Foundation',
    grantee: 'TechBuilder DAO',
    totalAmount: 10000,
    releasedAmount: 2000,
    startDate: '2026-01-01',
    cliffTime: '2026-04-01',
    vestingEnd: '2026-12-31',
    status: 'active',
    milestones: [
      { id: 'm1', title: 'Phase 1: Protocol Design', amount: 2000, status: 'approved', dueDate: '2026-03-01', description: 'Complete protocol architecture and spec' },
      { id: 'm2', title: 'Phase 2: Core Implementation', amount: 3000, status: 'submitted', dueDate: '2026-06-01', submittedDate: '2026-05-28', description: 'Implement core smart contracts' },
      { id: 'm3', title: 'Phase 3: Testing & Audit', amount: 2500, status: 'pending', dueDate: '2026-09-01', description: 'Complete testing and security audit' },
      { id: 'm4', title: 'Phase 4: Deployment', amount: 2500, status: 'pending', dueDate: '2026-12-01', description: 'Deploy to mainnet' },
    ],
  },
  {
    id: 'grant-002',
    title: 'Community Building Initiative',
    grantor: 'OpenFluid Foundation',
    grantee: 'Community Lead',
    totalAmount: 5000,
    releasedAmount: 0,
    startDate: '2026-04-01',
    cliffTime: '2026-07-01',
    vestingEnd: '2027-03-31',
    status: 'active',
    milestones: [
      { id: 'm1', title: 'Month 1-3: Community Setup', amount: 1500, status: 'pending', dueDate: '2026-06-30', description: 'Set up Discord, governance, initial members' },
      { id: 'm2', title: 'Month 4-6: Growth & Events', amount: 2000, status: 'pending', dueDate: '2026-09-30', description: 'Host events, grow community to 1000 members' },
      { id: 'm3', title: 'Month 7-12: Sustainability', amount: 1500, status: 'pending', dueDate: '2027-03-31', description: 'Establish self-sustaining community governance' },
    ],
  },
]

const liveEndpoint = '/api/grants-demo'

function toNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function formatDate(value: unknown): string {
  if (typeof value !== 'string') {
    return 'Unknown'
  }
  return value.split('T')[0] ?? value
}

export default function GrantsDemo() {
  const [activeTab, setActiveTab] = useState<'grantor' | 'grantee' | 'compliance'>('grantor')
  const [grants, setGrants] = useState<Grant[]>(mockGrants)
  const [selectedGrant, setSelectedGrant] = useState<string | null>(null)
  const [showCreateGrant, setShowCreateGrant] = useState(false)
  const [newGrant, setNewGrant] = useState({
    title: '',
    grantee: '',
    totalAmount: '',
    cliffMonths: '3',
    vestingMonths: '12',
  })

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const response = await fetch(liveEndpoint, { cache: 'no-store' })
        if (!response.ok) {
          return
        }

        const state = (await response.json()) as { live?: boolean; grants?: Grant[] }
        if (cancelled || !state.live || !state.grants?.length) {
          return
        }

        setGrants(state.grants)
        setSelectedGrant((current) => current ?? state.grants?.[0]?.id ?? null)
      } catch {
        // Keep the local mock fallback if live Canton access is unavailable.
      }
    }

    void load()
    const interval = setInterval(() => void load(), 15000)
    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [])

  const selected = grants.find((g) => g.id === selectedGrant) || grants[0]
  const vestingProgress = (selected.releasedAmount / selected.totalAmount) * 100
  const now = new Date()
  const cliffDate = new Date(selected.cliffTime)
  const isPastCliff = now >= cliffDate

  const handleApproveMilestone = (milestoneId: string) => {
    alert(`Approved milestone ${milestoneId}`)
  }

  const handleRejectMilestone = (milestoneId: string) => {
    alert(`Rejected milestone ${milestoneId}`)
  }

  const handleSubmitMilestone = (milestoneId: string) => {
    alert(`Submitted milestone ${milestoneId} for review`)
  }

  const handleCreateGrant = () => {
    if (newGrant.title && newGrant.grantee && newGrant.totalAmount) {
      alert('Grant created! (Demo only)')
      setNewGrant({ title: '', grantee: '', totalAmount: '', cliffMonths: '3', vestingMonths: '12' })
      setShowCreateGrant(false)
    }
  }

  return (
    <div className="min-h-screen">
      <header className="bg-primary-600 text-white p-6">
        <div className="max-w-6xl mx-auto">
          <h1 className="text-3xl font-bold">OpenFluid Grants Demo</h1>
          <p className="text-primary-100 mt-2">
            ConditionalStream + StreamVault for milestone-gated grant disbursement
          </p>
        </div>
      </header>

      <div className="max-w-6xl mx-auto p-6">
        <div className="flex gap-4 mb-6">
          <button
            onClick={() => setActiveTab('grantor')}
            className={`px-6 py-3 rounded-lg font-medium ${
              activeTab === 'grantor' ? 'bg-primary-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
            }`}
          >
            Grantor Dashboard
          </button>
          <button
            onClick={() => setActiveTab('grantee')}
            className={`px-6 py-3 rounded-lg font-medium ${
              activeTab === 'grantee' ? 'bg-primary-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
            }`}
          >
            Grantee Dashboard
          </button>
          <button
            onClick={() => setActiveTab('compliance')}
            className={`px-6 py-3 rounded-lg font-medium ${
              activeTab === 'compliance' ? 'bg-primary-600 text-white' : 'bg-white text-gray-600 border border-gray-200'
            }`}
          >
            Compliance Officer
          </button>
        </div>

        <div className="mb-6">
          <select
            value={selectedGrant || grants[0]?.id}
            onChange={(e) => setSelectedGrant(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg"
          >
            {grants.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title} - {g.grantee}
              </option>
            ))}
          </select>
        </div>

        {activeTab === 'grantor' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-semibold text-gray-900">Grant Overview</h2>
                <button
                  onClick={() => setShowCreateGrant(true)}
                  className="px-4 py-2 bg-primary-600 text-white rounded-lg font-medium hover:bg-primary-700"
                >
                  Create Grant
                </button>
              </div>

              <div className="grid grid-cols-4 gap-4 mb-6">
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm text-gray-500">Total Amount</p>
                  <p className="text-xl font-bold text-gray-900">{selected.totalAmount.toLocaleString()}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm text-gray-500">Released</p>
                  <p className="text-xl font-bold text-green-600">{selected.releasedAmount.toLocaleString()}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm text-gray-500">Cliff Date</p>
                  <p className="text-xl font-bold text-gray-900">{selected.cliffTime}</p>
                </div>
                <div className="bg-gray-50 rounded-lg p-4">
                  <p className="text-sm text-gray-500">Vesting End</p>
                  <p className="text-xl font-bold text-gray-900">{selected.vestingEnd}</p>
                </div>
              </div>

              <div className="mb-2 flex justify-between text-sm">
                <span className="text-gray-500">Vesting Progress</span>
                <span className="font-medium text-gray-900">{vestingProgress.toFixed(1)}%</span>
              </div>
              <div className="h-4 bg-gray-200 rounded-full overflow-hidden">
                <div className="h-full bg-primary-500 transition-all" style={{ width: `${vestingProgress}%` }} />
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">Milestones</h2>
              <div className="space-y-4">
                {selected.milestones.map((milestone, idx) => (
                  <div key={milestone.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <div className="flex items-center gap-3">
                          <span className="w-8 h-8 bg-primary-100 text-primary-600 rounded-full flex items-center justify-center text-sm font-medium">
                            {idx + 1}
                          </span>
                          <h3 className="font-semibold text-gray-900">{milestone.title}</h3>
                          <span
                            className={`px-2 py-1 rounded text-xs font-medium ${
                              milestone.status === 'approved'
                                ? 'bg-green-100 text-green-800'
                                : milestone.status === 'submitted'
                                ? 'bg-blue-100 text-blue-800'
                                : milestone.status === 'rejected'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-gray-100 text-gray-800'
                            }`}
                          >
                            {milestone.status}
                          </span>
                        </div>
                        <p className="text-sm text-gray-500 mt-1 ml-11">{milestone.description}</p>
                        <div className="flex gap-4 mt-2 ml-11 text-sm text-gray-500">
                          <span>Amount: {milestone.amount.toLocaleString()}</span>
                          <span>Due: {milestone.dueDate}</span>
                          {milestone.submittedDate && <span>Submitted: {milestone.submittedDate}</span>}
                        </div>
                      </div>
                      {milestone.status === 'submitted' && (
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleApproveMilestone(milestone.id)}
                            className="px-3 py-1 text-sm bg-green-500 text-white rounded hover:bg-green-600"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleRejectMilestone(milestone.id)}
                            className="px-3 py-1 text-sm bg-red-500 text-white rounded hover:bg-red-600"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'grantee' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">Your Grant</h2>
              <div className="bg-primary-50 rounded-lg p-6 text-center">
                <p className="text-sm text-primary-600 mb-2">
                  {isPastCliff ? 'Cliff passed - tokens are vesting' : 'In cliff period - no tokens released yet'}
                </p>
                <p className="text-5xl font-bold text-primary-900">{selected.releasedAmount.toLocaleString()}</p>
                <p className="text-primary-600 mt-2">
                  of {selected.totalAmount.toLocaleString()} tokens released
                </p>
                <div className="mt-4 h-3 bg-primary-200 rounded-full overflow-hidden">
                  <div className="h-full bg-primary-600" style={{ width: `${vestingProgress}%` }} />
                </div>
                <p className="text-sm text-primary-600 mt-2">
                  {isPastCliff
                    ? `Vesting linearly until ${selected.vestingEnd}`
                    : `Cliff ends on ${selected.cliffTime}`}
                </p>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">Submit Milestone</h2>
              <div className="space-y-4">
                {selected.milestones
                  .filter((m) => m.status === 'pending')
                  .map((milestone) => (
                    <div key={milestone.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                      <div>
                        <p className="font-medium text-gray-900">{milestone.title}</p>
                        <p className="text-sm text-gray-500">{milestone.description}</p>
                      </div>
                      <button
                        onClick={() => handleSubmitMilestone(milestone.id)}
                        className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700"
                      >
                        Submit
                      </button>
                    </div>
                  ))}
                {selected.milestones.filter((m) => m.status === 'pending').length === 0 && (
                  <p className="text-gray-500 text-center py-4">No pending milestones to submit</p>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'compliance' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">Pending Approvals</h2>
              <div className="space-y-4">
                {grants
                  .flatMap((g) => g.milestones.filter((m) => m.status === 'submitted'))
                  .map((milestone) => (
                    <div key={milestone.id} className="border border-gray-200 rounded-lg p-4">
                      <div className="flex justify-between items-center">
                        <div>
                          <p className="font-medium text-gray-900">{milestone.title}</p>
                          <p className="text-sm text-gray-500">{milestone.amount.toLocaleString()} tokens</p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleApproveMilestone(milestone.id)}
                            className="px-3 py-1.5 text-sm bg-green-500 text-white rounded"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleRejectMilestone(milestone.id)}
                            className="px-3 py-1.5 text-sm bg-red-500 text-white rounded"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                {grants.flatMap((g) => g.milestones.filter((m) => m.status === 'submitted')).length === 0 && (
                  <p className="text-gray-500 text-center py-4">No pending approvals</p>
                )}
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
              <h2 className="text-xl font-semibold text-gray-900 mb-4">KYC Status</h2>
              <div className="space-y-3">
                {grants.map((g) => (
                  <div key={g.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <span className="font-medium text-gray-900">{g.grantee}</span>
                    <span className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-sm">Verified</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {showCreateGrant && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center">
          <div className="bg-white rounded-xl p-6 w-96">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Create Grant</h3>
            <div className="space-y-4">
              <input
                type="text"
                placeholder="Grant Title"
                value={newGrant.title}
                onChange={(e) => setNewGrant({ ...newGrant, title: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="text"
                placeholder="Grantee"
                value={newGrant.grantee}
                onChange={(e) => setNewGrant({ ...newGrant, grantee: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <input
                type="number"
                placeholder="Total Amount"
                value={newGrant.totalAmount}
                onChange={(e) => setNewGrant({ ...newGrant, totalAmount: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  placeholder="Cliff (months)"
                  value={newGrant.cliffMonths}
                  onChange={(e) => setNewGrant({ ...newGrant, cliffMonths: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
                <input
                  type="number"
                  placeholder="Vesting (months)"
                  value={newGrant.vestingMonths}
                  onChange={(e) => setNewGrant({ ...newGrant, vestingMonths: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowCreateGrant(false)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg text-gray-700"
              >
                Cancel
              </button>
              <button onClick={handleCreateGrant} className="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg">
                Create
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
