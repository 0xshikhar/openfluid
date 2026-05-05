# OpenFluid - Pitch Deck

Use this deck with [openfluid-pitch.md](./openfluid-pitch.md). The spoken script lives there; this file is the slide-by-slide visual copy.

## Slide 1 - Title

**OpenFluid**

The payment streaming primitive for Canton

Build streams once. Reuse them across payroll, billing, and payouts.

Optional footer:

- Canton AI Hackathon

Visual direction:

- Large title on a dark or high-contrast background
- One simple stream diagram connecting app, ledger, and ops layers

## Slide 2 - The Problem

**Canton builders still have to assemble payment stream plumbing themselves**

They need to assemble the surrounding workflow:

- lifecycle logic
- state tracking
- operator controls
- balance visibility
- app and UI integration

Result:

- the app, ledger, and ops workflow drift apart

Visual direction:

- Three-column layout for app, ledger, and ops
- Broken lines or gaps between the columns

## Slide 3 - What Breaks

**When payment streams are custom-built, basic operations become fragile**

Examples:

- the app shows `active` while the ledger is `paused`
- top-ups are missed or applied late
- cancellations remain visible after state changes
- support and ops teams check logs, Slack, and spreadsheets
- every edge case becomes a ticket

Impact:

- missed settlements
- broken trust
- higher support burden
- manual reconciliation cost
- slower launches

Visual direction:

- Red or amber status cards
- Callouts showing state drift between app, ledger, and ops

## Slide 4 - The Missing Primitive

**Canton still lacks a reusable native layer for payment streams**

Builders want to express payment streams as a reusable product primitive, not as a one-off integration.

What they currently need to build:

- stream contract logic
- pause, resume, cancel, and settle actions
- live read model
- SDK or server wrapper
- integration and UI layer

Visual direction:

- Single primitive in the center
- Surrounding rings for contract, API, and UI work

## Slide 5 - OpenFluid

**OpenFluid is the reusable payment stream layer for Canton**

It gives builders:

- streaming contracts
- TypeScript SDK
- live balance reads
- lifecycle controls

Core value:

- One primitive. Multiple financial workflows.

Visual direction:

- Stack diagram with contracts, SDK, read layer, and apps
- One center stream primitive feeding multiple surfaces

## Slide 6 - What It Enables

**OpenFluid makes payment streams easier to ship on Canton**

Use cases:

- payroll for employees and contractors
- subscription billing for SaaS
- controlled disbursement for grants or treasury flows

Important:

- these are examples of the primitive in use, not separate products

Visual direction:

- Three small cards or icons
- Keep the first two examples visually strongest

## Slide 7 - Why Canton

**Canton is a strong fit because payment streams need privacy, controlled disclosure, and reliable settlement**

These workflows need:

- privacy
- controlled disclosure
- reliable settlement
- programmable state transitions

OpenFluid turns Canton’s strengths into a usable product layer for builders shipping payroll, billing, and payout flows.

Visual direction:

- Subtle Canton/network backdrop
- Privacy or shield motif paired with a payment stream diagram

## Slide 8 - Proof

**This is already working**

Built demos:

- payroll / payout demo
- subscription demo

Built on the same underlying stack:

- contracts
- SDK
- read routes
- live state handling

What this proves:

- the same primitive is reusable across payroll, billing, and payout flows

Optional proof artifacts to place on the slide:

- screenshots
- live app URLs
- a small architecture diagram

Visual direction:

- Two demo cards side by side
- Short labels: payroll/payout and subscription
- Optional screenshot placeholders

## Slide 9 - Why Now

**The bottleneck shows up when teams move from prototype to live payment streams**

As Canton teams move from demos to real payroll and billing flows, the lack of a native payment-streaming primitive becomes the bottleneck.

Without it:

- every team rebuilds the same plumbing
- moving from prototype to real workflow is painful
- the platform is harder to adopt for real payment use cases

OpenFluid removes that bottleneck.

Visual direction:

- Prototype-to-production timeline
- Bottleneck marker between demo and live workflow

## Slide 10 - Roadmap / Expansion

**Start with payment streams. Expand from there.**

Next use cases:

- grants
- conditional release

Positioning:

- these are follow-on use cases, not the product identity

Visual direction:

- Branching path or upward expansion diagram
- Keep the core primitive at the base

## Slide 11 - Ask

**We’re looking for**

- pilot interest from a Canton team shipping payroll, billing, or payout flows
- introductions to builders who need payment streaming workflows
- feedback on whether the primitive solves a real product gap

Optional stronger ask:

- a live pilot with a team that wants to ship payment streams on Canton

Visual direction:

- Final CTA block with a clear contact or demo prompt
