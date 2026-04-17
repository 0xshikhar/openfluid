export type DecimalString = string;
export type PartyId = string;
export type ContractId = string;

export interface OpenFluidLogger {
  info(message: string, details?: Record<string, unknown>): void;
  error?(message: string, details?: Record<string, unknown>): void;
}

export interface LedgerContract<TPayload> {
  contractId: ContractId;
  payload: TPayload;
}

export interface StreamToken {
  contractId?: ContractId;
  issuer: PartyId;
  owner: PartyId;
  asset: string;
  flowRate: DecimalString;
  lastSettled: string;
  balance: DecimalString;
  observers: PartyId[];
}

export type StreamStatus = 'StreamActive' | 'StreamPaused' | 'StreamCancelled' | 'StreamCompleted' | 'StreamLiquidated';

export type ComparisonOp = 'GreaterThan' | 'LessThan' | 'EqualTo';

export type TriggerType =
  | { kind: 'OracleThreshold'; oracleKey: string; operator: ComparisonOp; value: DecimalString }
  | { kind: 'TimeBased'; activateAt: string; deactivateAt: string | null }
  | { kind: 'MilestoneBased'; milestoneContractId: ContractId }
  | { kind: 'ManualApproval'; approvers: PartyId[]; requiredCount: number };

export interface StreamAgreement {
  contractId?: ContractId;
  streamId: string;
  sender: PartyId;
  receiver: PartyId;
  operator: PartyId;
  asset: string;
  flowRate: DecimalString;
  startTime: string;
  endTime: string | null;
  deposit: DecimalString;
  status: StreamStatus;
  complianceRef?: ContractId | null;
  senderTokenCid: ContractId;
  receiverTokenCid: ContractId;
  pausedAt: string | null;
}

export interface StreamProposal {
  contractId?: ContractId;
  streamId: string;
  sender: PartyId;
  receiver: PartyId;
  operator: PartyId;
  asset: string;
  flowRate: DecimalString;
  startTime: string;
  endTime: string | null;
  deposit: DecimalString;
  complianceRef?: ContractId | null;
  senderTokenCid: ContractId;
  receiverTokenCid: ContractId;
}

export interface DistributionPool {
  contractId?: ContractId;
  poolId: string;
  admin: PartyId;
  operator: PartyId;
  asset: string;
  flowRate: DecimalString;
  totalUnits: DecimalString;
  status: StreamStatus;
}

export interface PoolMembership {
  contractId?: ContractId;
  poolId: string;
  poolAdmin: PartyId;
  member: PartyId;
  units: DecimalString;
  flowRate: DecimalString;
  claimedUpTo: string;
  tokenCid: ContractId;
}

export interface StreamVault {
  contractId?: ContractId;
  vaultId: string;
  depositor: PartyId;
  beneficiary: PartyId;
  operator: PartyId;
  asset: string;
  totalAmount: DecimalString;
  vestingStart: string;
  vestingEnd: string;
  cliffTime: string | null;
  cliffAmount: DecimalString | null;
  released: DecimalString;
  status: StreamStatus;
  tokenCid: ContractId;
}

export interface ConditionalStream {
  contractId?: ContractId;
  streamId: string;
  sender: PartyId;
  receiver: PartyId;
  operator: PartyId;
  asset: string;
  flowRate: DecimalString;
  startTime: string;
  endTime: string | null;
  deposit: DecimalString;
  status: StreamStatus;
  triggerType: TriggerType;
  oracleRef: ContractId | null;
  milestoneRef: ContractId | null;
  complianceRef?: ContractId | null;
  senderTokenCid: ContractId;
  receiverTokenCid: ContractId;
  pausedAt: string | null;
}

export interface BalanceSnapshot {
  settled: DecimalString;
  realtime: DecimalString;
  lastSettled: string;
}

export interface StreamManagerParams {
  streamId?: string;
  receiver: PartyId;
  asset: string;
  flowRatePerSecond: DecimalString;
  deposit?: DecimalString;
  endTime?: string | null;
  complianceRefId?: ContractId | null;
  senderTokenCid: ContractId;
  receiverTokenCid: ContractId;
}

export interface CreatePoolParams {
  asset: string;
  flowRatePerSecond: DecimalString;
  adminTokenCid: ContractId;
  poolId?: string;
}

export interface AddMemberParams {
  memberParty: PartyId;
  units: DecimalString;
  memberTokenCid: ContractId;
}

export interface CreateVaultParams {
  beneficiary: PartyId;
  asset: string;
  totalAmount: DecimalString;
  vestingStart: string;
  vestingEnd: string;
  cliffTime?: string | null;
  cliffAmount?: DecimalString | null;
  tokenCid: ContractId;
}

export interface OpenFluidClientConfig {
  participantUrl: string;
  ledgerId?: string;
  party: PartyId;
  token: string;
  operatorParty?: PartyId;
  userId?: string;
  logger?: OpenFluidLogger;
}
