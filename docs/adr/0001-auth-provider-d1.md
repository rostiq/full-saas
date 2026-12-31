# ADR 0001 — Self-hosted email/password authentication with D1

**Status:** Accepted for guarded local implementation; not approved for production activation.
**Date:** 2026-12-31 · FS-03 / Issue #8

## Context

FullSaaS must work locally without a cloud account, external API credentials or paid services. Select a maintained library that handles credential verification, secure session cookies, CSRF, rate limits, email verification and password recovery rather than designing password cryptography. Hono, Cloudflare Workers and D1 remain the default stack. Authentication is not authorization.

## Decision

Use **Better Auth 1.7.32** (MIT, current stable release on this date) as the candidate implementation, with its native D1 adapter and standard Hono Request/Response handler. Pin tested versions and lock dependencies; Better Auth supports only its latest version, so review advisories before every upgrade or release. Its default password module uses native Node crypto scrypt in Node/workerd; do not reduce the work factor or replace hashing with an insecure custom algorithm. Use no managed Better Auth service, social provider, optional plugin, or secondary storage in the base module. No real email is sent by the test or local setup.

Primary references:
- [MIT license](https://github.com/better-auth/better-auth/blob/main/LICENSE.md) and [security advisories](https://github.com/better-auth/better-auth/security/advisories).
- [Native D1 support](https://better-auth.com/blog/1-5), [Hono integration](https://better-auth.com/docs/integrations/hono), [Workers guide](https://better-auth.com/docs/guides/cloudflare).
- [Password flow](https://better-auth.com/docs/authentication/email-password), [security defaults](https://better-auth.com/docs/reference/security).

Alternatives: Auth.js credentials require application-owned password and recovery behavior; a Firebase/Supabase-hosted identity would impose external configuration for a local-first core. Do not introduce a second authentication stack unless a tested blocker requires an explicit change of scope.

## D1 security proof and mandatory credential fence

Native D1 lacks interactive database transactions. Better Auth 1.7.32 consumes the reset token before revoking sessions and writing the password. In a disposable D1 database, two concurrent uses of the same reset token returned HTTP 200/400; the old session and password were rejected on the normal path. However, forcing an old-password login between the session deletion and password update resulted in a live session after reset. This is a real synthetic race, not a reported production incident. Do not expose the bare provider.

The isolated test harness demonstrates the two-part guard on the actual local workerd D1 runtime, with **two independently initialized auth instances**:

1. A D1 trigger on credential-password update atomically increments a server-owned credential revision and revokes every existing session as part of that credential update. A login issued after the provider's initial session deletion but before password update becomes invalid at commit.
2. A server-only request fence reads the authenticating account/revision **before** password verification and validates the returned account and revision again after the library creates its session but **before** releasing the response/cookie. If an older verification completes after a reset, deny the response and revoke only its exact issued session. Treat missing/uncertain state as failure. Do not expose alternative direct credential issuance routes or allow client input to set the revision/role. Keep session cache disabled and use authoritative D1 reads.

Both forced interleavings were denied in the guarded proof; the baseline test intentionally reproduces the unsafe unguarded configuration. This is not a completed application implementation. Do not ship the proof code, enable R2/KV, or use fabricated provider success. The next slice must turn this boundary into reviewed server code and versioned Drizzle/SQL migrations, run the same forced race tests through Hono, verify all other credential-changing operations, and cover rollback/errors, token expiry and prior reset-token invalidation. A failed reset may consume its token but must not grant a session for an obsolete credential; user requests a fresh reset instead. No shared secret or raw credentials/tokens in source, logs, mail API or generated assets.

### Integrated recovery fence

The local API now binds Better Auth reset tokens to a single live digest-only D1 recovery grant for the exact verified credential revision. The developer-only outbox is written in the issuance batch; repeat requests do not supersede a live grant. An atomic claim permits one completion attempt. The server-only account update hook passes the claimed operation ID into a D1 `BEFORE UPDATE` trigger, which rejects a missing, expired, superseded or wrong-revision grant at the password write. Terminal consumption, credential revision increment and session/token revocation are part of the same write. Provider-side pre-write session removal is deliberately disabled here because the D1 trigger is authoritative and a rejected or delayed provider write must not revoke newer sessions. This is not a custom password hashing implementation. The provider still verifies and consumes its own token and hashes credentials. A lost response is reconciled only from the exact persisted terminal operation. An unsuccessful claimed grant cannot be replayed; after expiry a new grant is allowed, but a stale operation cannot write even if the newer one has completed. The raw tokens are restricted to the local outbox; completion uses the trusted-Origin POST boundary. Do not activate production recovery from this synthetic evidence.

## Runtime and rollout

- Fixed trusted origin and CSRF defaults; HTTPS/secure HttpOnly cookies outside explicit loopback development; persistent server-side rate-limit state and sessions; require verified email before workspace access. Reject cross-origin, unsupported routes/providers, role injection and enumeration. Keep auth response logging redacted.
- Local mail delivery is an isolated developer-only outbox (no public mailbox API; local CLI inspection only, expiring messages) with actual verification and reset links. Production requires explicitly configured real email delivery; fail closed without it. Never treat a local mailbox as proof of a real user's email.
- Initial admin bootstrap is an explicit local operator action for an existing verified identity, atomically constrained to the first admin. No seeded/default passwords, public role escalation, or implicit admin by registration. Do not activate real users or production resources.
- The generated first-administrator migration uses one immutable singleton grant. The CLI only executes the fixed local D1 target, with an explicitly selected email encoded as SQL data. A concurrent or repeated bootstrap cannot replace the grant. The local read proof joins the provider-verified session with that grant and rechecks persisted expiry; future RBAC must preserve this initial evidence and enforce authorization in the same query/mutation as each scoped resource operation, not cache the proof endpoint as authority.
- The [Workers Free CPU budget](https://developers.cloudflare.com/workers/platform/pricing/) is 10 ms per invocation. Local D1 proof is not a measurement of Workers Free CPU or hosted delivery. Before any production email/password release, verify the exact Worker bundle, secure hashing latency/CPU and real configured email behavior under authorized free infrastructure; do not weaken hashing or silently buy capacity. A confirmed budget blocker warrants a separate reviewed deployment decision, not an insecure fallback.

## Reproduce

From the repository root:

```sh
npm ci --prefix test/auth-proof
npm --prefix test/auth-proof test
npm --prefix test/auth-proof audit --audit-level=high
```

Four tests passed on Node 24.24.0 with Better Auth 1.7.32 and Miniflare 5.20261217.1, including the baseline race and both guard interleavings. Existing narrow `miniflare -> ws 8.23.4` security override reused; audit reported zero vulnerabilities. Test package is private, test-only and not included in npm package files. It is intentionally independent from production source so the provider's behavior is falsifiable. The CLI and starter's existing checks remain mandatory. Replace the standalone proof with equivalent integrated tests when the auth implementation lands, retaining the regression evidence.

**Remaining FS-03 acceptance:** actual registration/verification/login/logout/revocation/recovery UI and server, local outbox, explicit administrator bootstrap, session expiration/rate-limit/CSRF/enumeration/role denials, checked migrations, direct Worker runtime and browser integration tests. No completion claimed yet.
