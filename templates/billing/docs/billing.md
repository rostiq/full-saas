# Optional Stripe test-mode billing

`--modules billing` adds a real local test-mode Stripe Checkout adapter and signed webhook-derived entitlement state. It does not provision an account, create a price, send money, enable live keys or make an external call until explicitly configured and a verified local user clicks **Open test checkout**. No card information is processed by the application. No paid plan is required to generate or run the core app.

## Local sandbox configuration

After a developer separately creates a test-mode recurring price and a sandbox webhook endpoint, use a test-only secret or restricted test API key with permission to create Checkout sessions. Never use live keys. Configure the local Worker bindings as secrets/variables:

- `FULL_SAAS_BILLING_MODE=stripe-test-local`
- `STRIPE_TEST_SECRET_KEY` (only `sk_test_` or `rk_test_`)
- `STRIPE_TEST_PRICE_ID` (one declared recurring test price; quantity one)
- `STRIPE_TEST_WEBHOOK_SECRET` (sandbox endpoint signing secret)

The endpoint is `POST /api/billing/webhook`; for this local-only starter, forward sandbox snapshot events to the local API host using the provider's documented local testing workflow. Configure API version `2026-12-16.endive` to match the pinned Checkout request and the strict event parser. Subscribe to `checkout.session.completed`, `checkout.session.expired`, and `customer.subscription.created`, `updated`, `deleted`. Do not expose the local auth API to the internet.

## Behavior and limits

The authenticated Billing page creates or resumes a single bounded checkout intent. The exact provider parameters and operation ID are stable for idempotent retries; no other user or price can be supplied by the client. A checkout is not an entitlement. Only a signed matching completion event binds its exact known test Checkout ID to the corresponding subscription and customer. The bound subscription's signed events then determine entitlement: active, automatically charged without paused collection, one exact recurring price/quantity, within the verified period end (at most 366 days). Trial, unknown, mismatched, expired and conflicting states withhold entitlement. A canceled subscription cannot be reactivated by replay or later events for that same subscription. A signed event for a known subscription with missing/mismatched metadata or customer withholds entitlement rather than silently retaining access. Older events cannot grant over newer state; conflicting same-second evidence fails closed. Returning from Checkout never grants access. Business feature routes should use the server helper `readBilling(db, verifiedSession, config, nowSeconds())` and check `entitled === true`; do not trust the browser badge.

The module keeps at most one open/unresolved intent and one non-terminal subscription per account. New checkout is allowed after signed expiry or terminal subscription state. If provider reply or webhook delivery is uncertain, the intent remains pending rather than risking a duplicate. History and event receipt caps are 500 checkouts, 5 new checkouts/account/day and 2000 event receipts. A full event ledger withholds all entitlement rather than leaving stale access after a failed receipt. This is a local reference integration, not an automated production reconciliation or subscription-management portal. Do not use with real cards or live customer data.

Primary refs: [Checkout sessions](https://docs.stripe.com/api/checkout/sessions/create), [subscriptions](https://docs.stripe.com/api/subscriptions/object), [webhook verification](https://docs.stripe.com/webhooks), [idempotency](https://docs.stripe.com/api/idempotent_requests). Tests use isolated D1 and synthetic provider HTTP responses and signed test events; no live provider calls or actual payments.
