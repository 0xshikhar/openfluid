# OpenFluid - Submission Rationale and Scope Notes

## Purpose

This note explains the reasoning behind the latest rewrite of `01-value-problem-statement.md` and the scope decision for the hackathon submission.

The short version is:

- keep the submission centered on the payment streaming primitive
- use the two live demo apps as proof points
- treat the rest of the product surface as secondary expansion
- remove broad platform language from the problem statement
- make the pain feel operational and easy for judges to verify

## What We Decided

We are now positioning the submission around the missing infrastructure primitive:

- payment streaming on Canton

The payroll / payout demo and the subscription demo are the strongest proof points because they are visible, concrete, and already represented in the demo stack.

Everything else in OpenFluid is still valuable, but it should be described as expansion, not the headline.

## Why We Narrowed The Scope

The earlier version of the problem statement was too broad for a hackathon pitch.

It tried to cover:

- payroll
- subscriptions
- grants
- revenue sharing
- treasury control
- institutional workflows
- builder tooling

That made the story feel like a platform catalog instead of a sharp product pitch.

Judges usually respond better to a single urgent pain than to a list of adjacent capabilities.

## What The New Wedge Is

The revised wedge is:

> Teams on Canton that need payment streams but do not want to rebuild state, operator controls, and settlement logic from scratch.

This is broad enough to cover both live demos, but narrow enough to sound like one product.

## Why The Two Demos Matter

The payroll/payout demo and the subscription demo are the clearest evidence that OpenFluid is real.

They show that the same stack can support:

- a payout-oriented workflow
- a billing workflow

That is a stronger submission story than trying to present many unproven categories at once.

## What Changed In `01-value-problem-statement.md`

### Before

- the statement opened with a platform-level framing
- it spread attention across many categories
- it used abstract language like "application layer" and "product platform"
- it mixed problem, solution, and expansion too early

### After

- the statement opens with a concrete pain
- the first wedge is tied to the two live demo flows
- the primary problem is easier to picture and verify
- the expansion story is moved to a separate section

## What We Kept

We kept the parts that are strongest and most believable:

- Canton-native positioning
- reusable payment stream primitives
- SDK + app surface as part of the product
- privacy and controlled disclosure
- a clear path from current demos to later use cases

## What We Deliberately Downgraded

We treated these as secondary, not primary:

- grants
- revenue sharing
- treasury-controlled release
- institutional workflows
- general builder enablement

Those are valid future directions, but they are not the clearest opening pitch.

## Guiding Rule For The Submission Pack

If a sentence could describe:

- banks
- DAOs
- enterprise workflow tools
- SaaS startups
- grant programs

then it is probably too broad for the main problem statement.

If a sentence describes:

- billing state drift
- payment state on-chain
- ops state in Slack or spreadsheets
- manual reconciliation of pause, resume, top-up, and cancel events

then it is probably aligned with the current wedge.

## Recommendation For The Rest Of The Pack

The rest of the submission should follow the same shape:

- primary story: payment streaming primitive for Canton
- proof: payroll / payout + subscription demos
- secondary story: grants and other payment workflows as expansion
- evidence: live demo apps, smoke tests, SDK, and on-chain primitives

If we keep that consistency, the submission reads like one coherent product instead of a product family.
