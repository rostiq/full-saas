# Optional integration matrix (source, FS-09)

Only actual selectable modules are accepted by the versioned creation configuration. Do not infer runtime integrations from future roadmap items or integration checklists. Published npm is separate from GitHub source.

| Module | Status in source | Prerequisite | Behavior / limits |
| --- | --- | --- | --- |
| Storybook | Implemented | Core | Isolated component catalog, dev dependencies only when selected; local build, no account. |
| PWA | Implemented in source | Core | Manifest, original icons and secure built worker, online data only; generic offline navigation, no storage/queue. No dependencies or provider account. Can combine with Storybook, which retains its own lock overlay. |
| Feature flags | Implemented in source | Core | Strict server-owned deployment JSON; localized dashboard tips, typed verified summary, default disabled, no database/service, never an authorization gate. Compatible with Storybook and PWA. |
| Notifications | Implemented in source | Core | Actual own access-audit inbox and idempotent read receipts; optional D1 migration 0007, bounded SQL pages, no external delivery. |
| Storage | Implemented in source | Core | Local private D1 small files, max 64 KiB and 10 per account, optional migration 0008, attachment-only downloads, deliberate own removal. Actual hosted quotas and abuse controls require separate review. |
| API keys | Implemented in source | Core | One-time random bearer, digest-only local storage, own profile:read scope, expiry and credential revision/revocation fence, optional migration 0009. No hosted activation. |
| Analytics | Implemented in source | Core | Opt-in server-side identifier-free daily aggregates of successful workspace/profile requests; admin-only 30-day view, migration 0010, no third-party service. |
| Webhooks | Implemented in source | Core | Explicitly configured local inbound HMAC status events, fresh timestamps, durable idempotent bounded receipt ledger and admin-only inspection, migration 0011. No outbound service or hosted activation. |
| Google OAuth | Implemented in source | Core | Explicit opt-in local OIDC flow, verified subject, no implicit email linking, atomic session fence, no provider token retention, migration 0012. No live Google activation. |
| Multi-tenancy | Implemented in source | Core | Explicit tenant owner and membership, scoped tenant notes and bounded lists, migration 0013. Personal and operational modules remain separate. |
| Teams | Implemented in source | Multi-tenant | Owner-only invitations, exact verified email and revision-bound acceptance, retained membership transitions, migration 0014. No external delivery. |
| Administrator approval | Implemented in source | Core | New accounts pending, explicit verified operator bootstrap and audited admin activation using existing single access model, migration 0015. |
| Two-factor authentication | Implemented in source | Core | Local password TOTP and one-use backup codes via pinned Better Auth; credential-revision challenge guard, replay fence, explicit enrollment/disable and atomic revocation, migration 0016; no trusted-device or external service. |
| Email | Implemented in source | Core | Explicit local operator Resend delivery of one current auth outbox item to one configured development inbox; durable bounded idempotent receipts, migration 0017; no external calls by default or hosted auth activation. |
| Billing | Implemented in source | Core | Test-only Stripe subscription Checkout with one scoped intent and provider idempotency; verified signature, bound subscription and exact event-derived entitlement with expiry/ordering fences, migration 0018. No live payment or provider activation. |
| AI | Implemented in source | Core | Explicit local-only Ollama model/tag/digest, fixed loopback, typed prompt and bounded nonstreaming output, resource and attempt caps, no automatic private context or tools; migration 0019. No cloud/paid provider or automatic model provisioning. |

The built-in local identity/email mailbox and account administrator role controls are existing core features; optional real external delivery and approval policies remain separate. Existing-project dependency/schema changes require explicit migration review; no auto-overwriting existing code.
