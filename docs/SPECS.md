# OpenFluid — Daml Contract Specifications

> Canonical field-by-field specs for all Daml contracts. If this file conflicts with `DAML_CONTRACT_SPECS.md`, this file wins.

---

## Module Structure

```
OpenFluid.StreamToken        -- daml/OpenFluid/StreamToken.daml
OpenFluid.StreamAgreement    -- daml/OpenFluid/StreamAgreement.daml
OpenFluid.DistributionPool   -- daml/OpenFluid/DistributionPool.daml
OpenFluid.ConditionalStream  -- daml/OpenFluid/ConditionalStream.daml
OpenFluid.StreamVault        -- daml/OpenFluid/StreamVault.daml
OpenFluid.Compliance         -- daml/OpenFluid/Compliance.daml
OpenFluid.Types              -- daml/OpenFluid/Types.daml (shared types)
OpenFluid.Triggers.Sentinel  -- daml/Triggers/SentinelTrigger.daml
OpenFluid.Triggers.Oracle    -- daml/Triggers/OracleTrigger.daml
```

---

## Types.daml — Shared Types

```haskell
module OpenFluid.Types where

data StreamStatus
  = StreamActive
  | StreamPaused
  | StreamCancelled
  | StreamCompleted
  | StreamLiquidated
  deriving (Eq, Show)

data ComparisonOp = GreaterThan | LessThan | EqualTo
  deriving (Eq, Show)

data TriggerAction
  = StartStream
  | StopStream
  | SetFlowRate Decimal
  deriving (Eq, Show)

-- Oracle price contract (Chainlink interface on Canton)
template OraclePrice
  with
    oracle    : Party
    feedKey   : Text       -- e.g. "ETH/USD"
    price     : Decimal
    updatedAt : Time
  where
    signatory oracle
    key (oracle, feedKey) : (Party, Text)
    maintainer key._1

    nonconsuming choice GetPrice : Decimal
      controller oracle
      do return price

-- Milestone record (created by authorized party on milestone completion)
template MilestoneRecord
  with
    streamId    : Text
    milestone   : Text
    completedBy : Party
    approvedBy  : Party
    completedAt : Time
  where
    signatory completedBy, approvedBy
```

---

## StreamToken.daml

```haskell
module OpenFluid.StreamToken where

import OpenFluid.Types

template StreamToken
  with
    issuer      : Party      -- Protocol operator; only issuer can UpdateFlowRate
    owner       : Party      -- Current holder of this token instance
    asset       : Text       -- CIP-56 asset ID
    flowRate    : Decimal    -- Net tokens/second. Positive = net inflow. Can be negative.
    lastSettled : Time       -- Timestamp when balance was last computed and written
    balance     : Decimal    -- Static balance as of lastSettled. Must be >= 0 after Settle.
    observers   : [Party]    -- Additional parties who can view (e.g. compliance officer)
  where
    signatory issuer, owner
    observer observers

    ensure balance >= 0.0

    nonconsuming choice ComputeBalance : Decimal
      controller owner
      do
        now <- getTime
        let elapsedMicros = convertRelTimeToMicroseconds (now `subTime` lastSettled)
        let elapsedSecs   = intToDecimal elapsedMicros / 1_000_000.0
        return (balance + flowRate * elapsedSecs)

    choice Settle : ContractId StreamToken
      controller owner
      do
        now    <- getTime
        newBal <- exercise self ComputeBalance
        archive self
        create this with
          balance     = newBal
          lastSettled = now

    choice UpdateFlowRate : ContractId StreamToken
      with delta : Decimal
      controller issuer
      do
        settledCid <- exercise self Settle
        token      <- fetch settledCid
        archive settledCid
        create token with flowRate = token.flowRate + delta

    choice Transfer : ContractId StreamToken
      with
        newOwner  : Party
        newIssuer : Optional Party
      controller owner
      do
        settledCid <- exercise self Settle
        token      <- fetch settledCid
        archive settledCid
        create token with
          owner  = newOwner
          issuer = case newIssuer of
                     Some i -> i
                     None   -> token.issuer

    choice Unwrap : ()
      controller owner
      do
        archive self
        return ()
```

---

## StreamAgreement.daml

```haskell
module OpenFluid.StreamAgreement where

import OpenFluid.Types
import OpenFluid.StreamToken
import OpenFluid.Compliance

-- Constants
depositBufferSeconds : Decimal = 14400.0   -- 4 hours
warningBufferSeconds : Decimal = 3600.0    -- 1 hour

template StreamAgreement
  with
    streamId         : Text
    sender           : Party
    receiver         : Party
    operator         : Party
    asset            : Text
    flowRate         : Decimal
    startTime        : Time
    endTime          : Optional Time
    deposit          : Decimal
    status           : StreamStatus
    complianceRef    : Optional (ContractId Compliance)
    senderTokenCid   : ContractId StreamToken
    receiverTokenCid : ContractId StreamToken
    pausedAt         : Optional Time
  where
    signatory sender, operator
    observer receiver

    ensure
      flowRate > 0.0 &&
      deposit >= flowRate * depositBufferSeconds

    choice CancelStream : ()
      with canceller : Party
      controller canceller
      do
        assert (canceller == sender || canceller == receiver)
        exercise senderTokenCid   (UpdateFlowRate (negate flowRate))
        exercise receiverTokenCid (UpdateFlowRate flowRate)
        archive self
        return ()

    choice PauseStream : ContractId StreamAgreement
      controller sender
      do
        assert (status == StreamActive)
        now <- getTime
        exercise senderTokenCid   (UpdateFlowRate (negate flowRate))
        exercise receiverTokenCid (UpdateFlowRate (negate flowRate))
        create this with
          status   = StreamPaused
          pausedAt = Some now

    choice ResumeStream : ContractId StreamAgreement
      controller sender
      do
        assert (status == StreamPaused)
        exercise senderTokenCid   (UpdateFlowRate flowRate)
        exercise receiverTokenCid (UpdateFlowRate flowRate)
        create this with
          status   = StreamActive
          pausedAt = None

    choice ModifyFlowRate : ContractId StreamAgreement
      with
        newFlowRate    : Decimal
        additionalDepo : Decimal
      controller sender
      do
        assert (status == StreamActive)
        assert (newFlowRate > 0.0)
        assert (deposit + additionalDepo >= newFlowRate * depositBufferSeconds)
        let delta = newFlowRate - flowRate
        exercise senderTokenCid   (UpdateFlowRate delta)
        exercise receiverTokenCid (UpdateFlowRate delta)
        create this with
          flowRate = newFlowRate
          deposit  = deposit + additionalDepo

    choice TopUpDeposit : ContractId StreamAgreement
      with amount : Decimal
      controller sender
      do
        assert (amount > 0.0)
        create this with deposit = deposit + amount

    nonconsuming choice CheckSolvency : Bool
      controller operator
      do
        now <- getTime
        let elapsed  = intToDecimal (convertRelTimeToMicroseconds (now `subTime` startTime)) / 1_000_000.0
        let streamed  = flowRate * elapsed
        let projected = deposit - streamed
        return (projected > flowRate * warningBufferSeconds)

    choice LiquidateStream : ()
      controller operator
      do
        solvent <- exercise self CheckSolvency
        assert (not solvent)
        exercise senderTokenCid   (UpdateFlowRate (negate flowRate))
        exercise receiverTokenCid (UpdateFlowRate (negate flowRate))
        archive self
        return ()
```

---

## DistributionPool.daml

```haskell
module OpenFluid.DistributionPool where

import OpenFluid.Types
import OpenFluid.StreamToken

template DistributionPool
  with
    poolId        : Text
    admin         : Party
    operator      : Party
    asset         : Text
    flowRate      : Decimal
    totalUnits    : Decimal
    status        : StreamStatus
  where
    signatory admin, operator
    key poolId : Text
    maintainer admin

    ensure totalUnits >= 0.0 && flowRate >= 0.0

    choice AddMember : (ContractId DistributionPool, ContractId PoolMembership)
      with
        newMember      : Party
        units          : Decimal
        memberTokenCid : ContractId StreamToken
      controller admin
      do
        assert (status == StreamActive)
        assert (units > 0.0)
        now <- getTime
        let memberRate = (units / (totalUnits + units)) * flowRate
        exercise memberTokenCid (UpdateFlowRate memberRate)
        newPoolCid <- create this with totalUnits = totalUnits + units
        memberCid <- create PoolMembership with
          poolId      = poolId
          poolAdmin   = admin
          member      = newMember
          units       = units
          flowRate    = memberRate
          claimedUpTo = now
          tokenCid    = memberTokenCid
        return (newPoolCid, memberCid)

    choice RemoveMember : ContractId DistributionPool
      with memberCid : ContractId PoolMembership
      controller admin
      do
        membership <- fetch memberCid
        assert (membership.poolId == poolId)
        exercise memberCid ClaimAccrued
        exercise membership.tokenCid (UpdateFlowRate (negate membership.flowRate))
        archive memberCid
        create this with totalUnits = totalUnits - membership.units

template PoolMembership
  with
    poolId      : Text
    poolAdmin   : Party
    member      : Party
    units       : Decimal
    flowRate    : Decimal
    claimedUpTo : Time
    tokenCid    : ContractId StreamToken
  where
    signatory poolAdmin, member

    nonconsuming choice ComputeAccrued : Decimal
      controller member
      do
        now <- getTime
        let elapsed = intToDecimal (convertRelTimeToMicroseconds (now `subTime` claimedUpTo)) / 1_000_000.0
        return (flowRate * elapsed)

    choice ClaimAccrued : ContractId PoolMembership
      controller member
      do
        now <- getTime
        exercise tokenCid Settle
        create this with claimedUpTo = now
```

---

## StreamVault.daml

```haskell
module OpenFluid.StreamVault where

import OpenFluid.Types
import OpenFluid.StreamToken

template StreamVault
  with
    vaultId      : Text
    depositor    : Party
    beneficiary  : Party
    operator     : Party
    asset        : Text
    totalAmount  : Decimal
    vestingStart : Time
    vestingEnd   : Time
    cliffTime    : Optional Time
    cliffAmount  : Optional Decimal
    released     : Decimal
    status       : StreamStatus
    tokenCid     : ContractId StreamToken
  where
    signatory depositor, operator
    observer beneficiary

    ensure totalAmount > 0.0 && vestingEnd > vestingStart

    nonconsuming choice ComputeVested : Decimal
      controller beneficiary
      do
        now <- getTime
        if now < vestingStart
          then return 0.0
          else do
            let cliffReleased = case (cliffTime, cliffAmount) of
                  (Some ct, Some ca) | now >= ct -> ca
                  _                              -> 0.0
            let linearAmt = totalAmount - (case cliffAmount of Some ca -> ca; None -> 0.0)
            let elapsed = intToDecimal (convertRelTimeToMicroseconds (now `subTime` vestingStart)) / 1_000_000.0
            let duration = intToDecimal (convertRelTimeToMicroseconds (vestingEnd `subTime` vestingStart)) / 1_000_000.0
            let linearVested = min linearAmt (linearAmt * (elapsed / duration))
            return (cliffReleased + linearVested)

    choice ClaimVested : ContractId StreamVault
      controller beneficiary
      do
        totalVested <- exercise self ComputeVested
        let claimable = totalVested - released
        assert (claimable > 0.0)
        exercise tokenCid (Transfer beneficiary None)
        create this with released = released + claimable

    choice RevokeVault : ()
      with reason : Text
      controller depositor
      do
        archive self
        return ()
```

---

## Compliance.daml

```haskell
module OpenFluid.Compliance where

template Compliance
  with
    complianceId      : Text
    streamId          : Text
    complianceOfficer : Party
    sender            : Party
    receiver          : Party
    jurisdiction      : Text
    kycVerified       : Bool
    amlApproved       : Bool
    maxFlowRatePerSec : Optional Decimal
    expiresAt         : Optional Time
  where
    signatory complianceOfficer
    observer sender, receiver

    nonconsuming choice CheckValid : Bool
      controller complianceOfficer
      do
        now <- getTime
        let notExpired = case expiresAt of Some t -> now < t; None -> True
        return (kycVerified && amlApproved && notExpired)

    choice UpdateKYC : ContractId Compliance
      with newStatus : Bool
      controller complianceOfficer
      do create this with kycVerified = newStatus

    choice UpdateAML : ContractId Compliance
      with newStatus : Bool
      controller complianceOfficer
      do create this with amlApproved = newStatus

    choice RevokeCompliance : ()
      controller complianceOfficer
      do archive self; return ()
```

---

## Key Design Decisions

| Decision | Rationale |
|---|---|
| Lazy settlement | Avoids writing to Canton ledger every second; balance computed on Settle |
| Deposit buffer = 4 hours | Matches Superfluid's real-world tested buffer |
| Operator as signatory | Needs to exercise LiquidateStream and UpdateFlowRate choices |
| NET flowRate on StreamToken | Consolidates all streams into one token per asset per party |
| Separate PoolMembership contracts | Members only see their own membership, not others |
| Oracle as Canton contract | External HTTP calls break Canton's privacy guarantee |
