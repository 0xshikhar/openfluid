export interface PayrollMember {
  id: string
  member: string
  units: number
  accrued: number
  lastClaimed: string
}

export interface PayrollPool {
  id: string
  name: string
  admin: string
  operator: string
  asset: string
  totalFlowRate: number
  totalUnits: number
  status: 'active' | 'paused' | 'completed'
  members: PayrollMember[]
}

export interface PayrollSummary {
  totalEmployees: number
  activeMembers: number
  payrollPerMonth: number
  reserveBuffer: number
}

export interface PayrollDemoState {
  live: boolean
  currentParty: string
  pool: PayrollPool
  summary: PayrollSummary
  message?: string
}

export interface CreatePoolForm {
  asset: string
  flowRatePerSecond: string
  adminTokenCid: string
}

export interface AddMemberForm {
  memberParty: string
  units: string
  memberTokenCid: string
}

export interface UpdateFlowForm {
  newFlowRate: string
}

export const mockPool: PayrollPool = {
  id: 'pool-001',
  name: 'Engineering Team Payroll',
  admin: 'OpenFluidPayrollAdmin',
  operator: 'OpenFluidPayrollAdmin',
  asset: 'USDC',
  totalFlowRate: 100,
  totalUnits: 1000,
  status: 'active',
  members: [
    { id: '1', member: 'Alice Chen', units: 400, accrued: 12.5, lastClaimed: '2026-04-12 10:00' },
    { id: '2', member: 'Bob Smith', units: 300, accrued: 9.38, lastClaimed: '2026-04-12 10:00' },
    { id: '3', member: 'Carol Davis', units: 200, accrued: 6.25, lastClaimed: '2026-04-12 10:00' },
    { id: '4', member: 'David Wilson', units: 100, accrued: 3.12, lastClaimed: '2026-04-12 10:00' },
  ],
}

export const mockSummary: PayrollSummary = {
  totalEmployees: 4,
  activeMembers: 4,
  payrollPerMonth: 72000,
  reserveBuffer: 18000,
}

export const defaultPayrollState: PayrollDemoState = {
  live: false,
  currentParty: 'OpenFluidPayrollAdmin',
  pool: mockPool,
  summary: mockSummary,
  message: 'Local payroll demo mode',
}

export function toNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export function formatDateTime(value: unknown): string {
  if (typeof value !== 'string') {
    return 'Never'
  }

  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export function formatDateOnly(value: unknown): string {
  if (typeof value !== 'string') {
    return 'Never'
  }

  return value.includes('T') ? value.split('T')[0] : value
}

export function buildSummary(pool: PayrollPool): PayrollSummary {
  const activeMembers = pool.members.filter((member) => member.accrued >= 0).length
  const payrollPerMonth = pool.totalFlowRate * 24 * 30
  const reserveBuffer = pool.members.reduce(
    (sum, member) => sum + (Number.isFinite(member.accrued) ? member.accrued : 0),
    0,
  )

  return {
    totalEmployees: pool.members.length,
    activeMembers,
    payrollPerMonth,
    reserveBuffer,
  }
}
