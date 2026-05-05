# OpenFluid - Value / Problem Statement

## Summary

OpenFluid is the payment streaming primitive for Canton that lets builders launch recurring payment streams without rebuilding lifecycle logic from scratch.

It gives builders the contracts, SDK, and read layer they need to manage stream state, balances, and status from one system.

For a Canton team, that means a stream can be reused across products instead of built as a one-off integration.

The core problem is simple: the first teams shipping money flows on Canton still have to build the surrounding lifecycle, state, and operator plumbing themselves.

## The Missing Primitive

Canton is a strong base for private, programmable financial workflows, but builders still need a native payment streaming layer they can reuse across products.

Today, if a team wants to launch a streaming payment workflow, they usually have to build:

- the contract logic for the stream itself
- the lifecycle actions for create, pause, resume, top up, cancel, and settle
- the read layer that shows live state
- the SDK or server layer that app teams can call safely
- the UI or integration surface that makes the workflow usable

That is too much plumbing for something that should be a standard building block.

## The Problem

The first teams shipping billing or payout workflows on Canton want recurring money flows, but the platform does not give them a ready-made streaming layer they can build on.

Without that primitive, every team ends up rebuilding the same workflow infrastructure:

- payment lifecycle handling
- balance computation
- operator actions and permissions
- read models for live status
- integration glue between ledger logic and product code

That slows down development and makes each implementation harder to trust, harder to maintain, and harder to extend.

## Why It Hurts

The pain is concrete when a stream is custom-built:

- the app can show `active` while the ledger is already `paused`
- top-ups can be missed or applied late
- cancellations can stay visible in the UI after the ledger changed
- support and ops teams have to check logs, Slack, and spreadsheets to answer basic questions
- every edge case becomes a ticket instead of a reusable capability

That translates into missed settlements, broken trust, support escalations, and slower launches.

## What OpenFluid Does

OpenFluid provides the reusable layer that Canton builders can use:

- contracts for streaming payments and lifecycle control
- a TypeScript SDK for product integration
- a read layer for balances and live state
- live demo applications that prove the primitive works in practice

The goal is simple: define the stream once, then reuse it across multiple product surfaces.

## What It Enables

OpenFluid makes it easier to ship recurring payment workflows such as:

- recurring billing
- payroll and contractor payouts
- controlled disbursement
- other recurring money flows

Those are examples of the primitive in use. They are not separate products.

## Why Canton Matters

Canton is a strong fit because these workflows need privacy, controlled disclosure, and reliable settlement.

OpenFluid uses that foundation to make payment streaming product-ready instead of leaving it as raw contract logic.

## Why This Matters

The value is not that OpenFluid can represent a stream. The value is that teams do not need to rebuild the same lifecycle plumbing every time they ship one.

As more teams try to ship real payment workflows on Canton, the lack of a native streaming primitive becomes a bottleneck as soon as they move past a prototype.

That matters now because the first teams shipping real money flows on Canton need something they can use immediately, not a contract recipe they still have to finish themselves.

## Proof In The Stack

OpenFluid is already backed by a working stack:

- a payroll / payout demo
- a subscription demo
- the underlying contracts and SDK needed to support both
- read routes and live state handling

Those demos show the same underlying primitive can support both payout and billing flows, which is what makes it reusable.

## Secondary Expansion

Once the payment streaming layer is in place, the same infrastructure can extend into:

- grants
- revenue sharing
- treasury-controlled release
- other recurring or conditional financial workflows

Those are follow-on use cases, not the primary identity of the product.

## One-Sentence Positioning

OpenFluid is the payment streaming primitive for Canton, giving builders the contracts, SDK, and read layer to create and manage programmable payment streams without rebuilding lifecycle plumbing from scratch.

## Hackathon Fit

The project fits the Canton AI Hackathon because it demonstrates a missing infrastructure primitive, proves it with live payroll and subscription demos, and shows a credible path to more payment workflows on Canton.
