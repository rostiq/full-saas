# FullSaaS architecture

## Baseline and target

Keep the existing React + strict TypeScript + Vite + Tailwind + Lucide, Hono/Cloudflare Workers, D1/Drizzle, Zod/OpenAPI, npm workspaces, Vitest, Playwright/axe and GitHub Actions. The existing monorepo and feature organization are the foundation; do not migrate frameworks just to implement the roadmap. A modular monolith is preferred, with narrowly scoped feature interfaces and independently selectable integrations. No microservices, mandatory queue, cache, paid provider or new infrastructure by default.

Current code: apps/web is the readiness UI; apps/api exposes readiness/OpenAPI and app_metadata; packages/ui exports Button, Card, StatusBadge and a theme; packages/contracts owns shared schemas. The CLI distributes template files and managed standards. PR #5 is merged into main; Storybook remains opt-in and is not yet published. The following structure is a target, not a claim of implementation:

```text
my-app/
  apps/web/src/{app,features}/
  apps/api/src/{features,db}/
  apps/api/migrations/
  packages/ui/
  packages/contracts/
  packages/config/       # introduce when shared config is needed
  packages/i18n/         # introduce when locales are shared
  packages/auth/         # only safe shared contracts; secrets stay server-side
  packages/database/     # only if justified; initially retain apps/api/src/db
  tests/
  docs/
  .agents/skills/
  .github/workflows/
  AGENTS.md
```

Avoid creating empty packages to match the diagram. Keep DB and authentication implementation server-side; never import server-only modules into the browser. Introduce shared packages only for genuinely shared boundaries.

## Responsibilities and SSOT

| Concern | Owner / boundary |
| --- | --- |
| Brand and UI themes | One typed brand configuration and semantic token source in shared UI; no per-page duplicate colors |
| Localization | One catalog per locale and shared typed keys; translate labels from catalog, not JSX literals |
| UI | Reuse → Extend → Compose → Create; stable public exports, accessible primitives |
| Client state | Local transient UI state; server state through typed API layer; no premature global store |
| Contracts | Zod/OpenAPI authoritative runtime request/response schemas; typed client interfaces |
| API | Hono routes validate input, authenticate and authorize; use cases/services own domain logic; repos own data access |
| Persistence | D1/Drizzle schema and versioned SQL migrations; constraints, parameterized queries, bounded pagination |
| Identity | Selected maintained auth library/provider; server-side session and role checks, client receives minimum necessary fields |
| Generation | CLI, templates/overlays, validated module manifest and locked dependency tree; preserve user files |
| Status | GitHub roadmap issues and exact CI results; docs describe product target, not invented completion |

Use existing ESLint JSX/boundary rules; stable data arrays, calculations and named handlers outside JSX. Prefer straightforward code, strict TS, schema validation, meaningful names/constants, KISS, DRY, YAGNI. Extract after actual reuse rather than speculative abstractions.

## Security and data flow

Browser -> typed API on the same origin in deployed app (local Vite proxy) -> validated route -> authenticated principal -> server-side permission policy -> feature service -> parameterized D1 access. Never trust a role, tenant, object ID or permission from a client. Default deny with explicit resource ownership. Use CSRF controls for state changes, appropriate secure HttpOnly/SameSite cookies, session rotation/revocation, controlled redirect allowlists, and rate limits. Local HTTP/dev configuration must be isolated and fail closed outside development.

FS-03 selects Better Auth for guarded local implementation in [ADR 0001](adr/0001-auth-provider-d1.md), which records the actual native D1 recovery race and the required credential revision fence. Runtime integration and production activation remain gated by the ADR and roadmap acceptance. Do not implement custom crypto/password hashing or an insecure demo credential. Local email recovery works against a local isolated mailbox; production requires explicitly configured real delivery. No email verification, identity proof or privileged role may be fabricated. An explicit initial administrator bootstrap must be safe, non-public and tested. Authentication and authorization are distinct.

Data model starts with users, roles/permissions, sessions, user preferences and audit events where the chosen auth system requires them. Add profile, membership/tenant, and integration schemas only as needed. Use unique/foreign/check constraints, timestamps and bounded queries. Keep authoritative role and session decisions on the server; audit actor/action/resource/time and redacted outcome. Do not log tokens/passwords, personal data unnecessarily or provider secrets.

Optional multi-tenancy adds verified membership and tenant ownership to every data path, including exports, files, cache and jobs. Negative isolation tests are mandatory. Billing uses provider-side verification and idempotent webhooks; do not grant entitlements based on client redirects or store card data. External integrations have narrow interfaces and explicit environment bindings, no secrets in browser or PR code.

## Module composition and local development

Core contains only common working modules. CLI opt-ins must be deterministic and locked, with validated module IDs, prerequisites and conflicts; do not duplicate default files or dynamically execute arbitrary input. For existing apps, plan/report collisions, preserve changed files and require explicit review of migrations; no silent overwrites. Maintain compatibility with current create/init/doctor/verify/update/export behavior and no-install. FS-08 owns the module registry/config and safe add workflow; FS-09 owns individual integrations. Storybook, when selected, reuses the UI theme and components, remains separate from the app bundle and is built in verification.

Local D1 requires no Cloudflare account. Synthetic seed data and explicit local configuration are used by tests. All stateful resources are isolated between local, CI, opt-in stage and production. No secret deployment credentials are required for default creation; all production bindings must be supplied by the owner. Validate env at startup, refuse wrong deployment target, and avoid implicit provisioning.

## Delivery and verification

Current CI: npm ci, CLI typecheck/node tests, dependency audit, packed default starter smoke (lint, strict typecheck, Vitest, build, E2E, axe). PR #5 expanded the opt-in Storybook smoke. Keep stable aggregate quality-gate and existing checks. Add formatting, secrets scanning, auth/RBAC/tenant negative tests, migration tests, visual regression and release tooling in the relevant roadmap phases; optional tools must not become default runtime dependencies.

Use short-lived branches and protected main. Review current exact commit and required checks before any authorized merge. Staging is separate and opt-in, with synthetic data, smoke checks and no production tokens. Schema migrations are reviewed and backward-compatible; rehearse from previous schema and verify data integrity and restore/forward-fix strategy before promotion. Do not run irreversible migrations automatically. No production deployment, paid service or npm publication without separate explicit owner approval. The manually dispatched trusted publishing workflow requires the reviewed source SHA/version and tests one exact tarball, then validates its digest again before the protected publish job.

## Decisions not yet made

- Authentication implementation and isolated local email adapter (FS-03; [ADR 0001](adr/0001-auth-provider-d1.md) selects the guarded provider).
- Router/form/table additions and other dependencies only after compatibility/reuse review.
- Optional module interaction matrix, configuration format and install mechanics (FS-08).
- External provider selection, pricing/free-tier limits, release-specific supported scope (FS-09/FS-11).
- Do not infer these choices from target directory names or planned flags.

See PRODUCT_REQUIREMENTS.md and ROADMAP.md for scope, acceptance and sequencing.
