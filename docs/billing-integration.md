# Add billing (implementation checklist)

No payment code was enabled and no provider account was created. Integrate only if product needs monetization.

- Choose provider/price plans and entitlements; verify current provider terms and costs.
- Use server-side customer/tenant mapping and provider checkout/customer portal. Never trust user-supplied price, role or entitlement; do not store card data.
- Verify webhook signatures and replay windows, persist dedupe keys, reconcile out-of-order events and handle retries. Grant entitlements from verified provider states, not client redirects.
- Test subscription lifecycle in sandbox (trial, upgrade, downgrade, cancellation, failed payment, refund and cross-tenant access). Require approval before real charges.
- Add safe migrations, audit trails, privacy/retention policy and staging/prod-scoped credentials.
