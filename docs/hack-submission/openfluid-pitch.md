# OpenFluid - Demo Script

This is a 5-minute demo talk track for the landing page, payroll demo, and subscription demo.

## Flow

- Open the landing page first.
- Show the payroll demo.
- Show the subscription demo.
- Close with the reuse message.

## Script

### 0:00 to 0:45 - Landing page

**Say:**

"This is OpenFluid, the payment streaming primitive for Canton.

The goal is to take a workflow that teams usually rebuild by hand and make it reusable.

OpenFluid gives Canton builders one layer for stream lifecycle, live state, operator controls, and balance visibility.

So instead of wiring that plumbing together every time, teams can build the stream once and reuse it across payroll, billing, and payouts."

### 0:45 to 2:45 - Payroll demo

**Say:**

"I’ll start with payroll.

This demo shows how OpenFluid handles the payment stream lifecycle on Canton.

On this screen, the important thing is that the app is reading the live stream state, not a disconnected mock.

You can see the current pool or member state here, and that gives the operator a single place to understand what is happening."

If you trigger an action:

"Now I’ll update the stream.

Watch the state change in the UI as the action is processed.

That is the main benefit here: the application state and the underlying Canton state stay aligned."

Add a short follow-up if needed:

"That means fewer reconciliation issues, fewer support checks, and less manual cleanup when the workflow changes."

### 2:45 to 4:30 - Subscription demo

**Say:**

"Next I’ll switch to subscription billing.

This is the same underlying primitive, but now applied to a recurring payment workflow.

Here we can pause, resume, top up, and cancel the stream without rebuilding a separate backend system for each action.

The point is not just that the demo works. The point is that the same payment-stream layer is reusable across a second workflow."

If you trigger an action:

"You can see the live status update immediately.

That is what makes the primitive useful for production billing and payout flows, where the UI, the ledger, and the operator view all need to stay in sync."

### 4:30 to 5:00 - Closing

**Say:**

"So the takeaway is simple: OpenFluid turns payment streaming on Canton into reusable infrastructure instead of custom plumbing.

That is what lets teams launch payroll, billing, and payout flows faster with less lifecycle code to rebuild each time."

## Short Version

If you need to compress the demo, use these lines:

- "This is OpenFluid, the payment streaming primitive for Canton."
- "The landing page shows the reusable layer for stream lifecycle, live state, and operator controls."
- "The payroll demo shows the UI and Canton state staying aligned."
- "The subscription demo shows the same primitive reused for recurring billing."
- "OpenFluid turns payment streaming into reusable infrastructure instead of custom plumbing."
