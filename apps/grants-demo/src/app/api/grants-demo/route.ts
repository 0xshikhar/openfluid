import { NextResponse } from 'next/server'
import { OpenFluidClient } from '@openfluid/sdk'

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

type LiveConfig = {
  participantUrl?: string
  ledgerId?: string
  party?: string
  token?: string
  operatorParty?: string
}

type GrantDemoState = {
  live: boolean
  grants: Grant[]
  message?: string
}

const VAULT_TEMPLATE_ID = '#openfluid:OpenFluid.StreamVault:StreamVault'
const MILESTONE_TEMPLATE_ID = '#openfluid:OpenFluid.Types:MilestoneRecord'

function toNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

function formatDate(value: unknown): string {
  if (typeof value !== 'string') {
    return 'Unknown'
  }

  return value.includes('T') ? value.split('T')[0] : value
}

function getLiveConfig(): LiveConfig {
  return {
    participantUrl: process.env.OPENFLUID_PARTICIPANT_URL ?? process.env.NEXT_PUBLIC_OPENFLUID_PARTICIPANT_URL,
    ledgerId: process.env.OPENFLUID_LEDGER_ID ?? process.env.NEXT_PUBLIC_OPENFLUID_LEDGER_ID,
    party: process.env.OPENFLUID_PARTY ?? process.env.NEXT_PUBLIC_OPENFLUID_PARTY,
    token: process.env.OPENFLUID_LEDGER_TOKEN ?? process.env.NEXT_PUBLIC_OPENFLUID_LEDGER_TOKEN,
    operatorParty: process.env.OPENFLUID_OPERATOR_PARTY ?? process.env.NEXT_PUBLIC_OPENFLUID_OPERATOR_PARTY,
  }
}

function loadClient(config: LiveConfig): OpenFluidClient | null {
  if (!config.participantUrl || !config.party || !config.token) {
    return null
  }

  return new OpenFluidClient({
    participantUrl: config.participantUrl,
    ledgerId: config.ledgerId,
    party: config.party,
    token: config.token,
    operatorParty: config.operatorParty ?? config.party,
  })
}

async function buildGrantState(): Promise<GrantDemoState> {
  const client = loadClient(getLiveConfig())
  if (!client) {
    return { live: false, grants: [], message: 'Live grants demo is not configured' }
  }

  try {
    const vaults = await client.query<any>(VAULT_TEMPLATE_ID, {})
    const milestones = await client.query<any>(MILESTONE_TEMPLATE_ID, {})

    const grants: Grant[] = vaults.map((entry, index) => {
      const relatedMilestones: Milestone[] = milestones
        .filter((milestone) => milestone.payload.streamId === entry.payload.vaultId || milestone.payload.streamId === entry.payload.vaultId.replace(/^vault-/, ''))
        .map((milestone, milestoneIndex) => {
          const status: Milestone['status'] = milestone.payload.completedAt && milestone.payload.approvedBy
            ? 'approved'
            : milestone.payload.completedBy
              ? 'submitted'
              : 'pending'

          return {
            id: String(milestoneIndex + 1),
            title: String(milestone.payload.milestone),
            amount: toNumber(entry.payload.totalAmount) / Math.max(1, milestones.length),
            status,
            dueDate: formatDate(entry.payload.vestingEnd),
            submittedDate: formatDate(milestone.payload.completedAt),
            description: `${milestone.payload.completedBy} → ${milestone.payload.approvedBy}`,
          }
        })

      return {
        id: String(index + 1),
        title: String(entry.payload.vaultId),
        grantor: String(entry.payload.depositor),
        grantee: String(entry.payload.beneficiary),
        totalAmount: toNumber(entry.payload.totalAmount),
        releasedAmount: toNumber(entry.payload.released),
        startDate: formatDate(entry.payload.vestingStart),
        cliffTime: formatDate(entry.payload.cliffTime ?? entry.payload.vestingStart),
        vestingEnd: formatDate(entry.payload.vestingEnd),
        status:
          entry.payload.status === 'StreamCompleted'
            ? 'completed'
            : entry.payload.status === 'StreamCancelled'
              ? 'cancelled'
              : 'active',
        milestones: relatedMilestones,
      }
    })

    return {
      live: grants.length > 0,
      grants,
      message: grants.length > 0 ? 'Live grants data loaded from Canton' : 'No live grants found, using local demo data',
    }
  } catch (error) {
    return {
      live: false,
      grants: [],
      message: error instanceof Error ? error.message : 'Unable to load live grants data',
    }
  }
}

export async function GET() {
  const state = await buildGrantState()
  return NextResponse.json(state, { headers: { 'Cache-Control': 'no-store' } })
}
