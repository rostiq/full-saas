# Architecture and stack selection

## Design decisions

- Define users, workflows, roles, data ownership, isolation, scale, budget, availability, compliance and measurable acceptance criteria before choosing infrastructure.
- Start with a modular monolith: modules own domain behavior and data access. Expose narrow interfaces; do not reach into another feature's internals. Extract services only when independent scaling, deployment, ownership or isolation justifies their operational cost.
- Apply clean architecture pragmatically: domain rules independent of React, HTTP and DB; application use cases coordinate them; infrastructure implements IO. A simple CRUD app needs fewer layers than a complex domain. Avoid abstract base repositories and unnecessary DI frameworks.
- Use feature-oriented or Feature-Sliced Design (FSD) frontend boundaries following the existing repository. Import downward through public entry points; avoid cycles and deep cross-feature imports. Use monorepo only where shared packages and independent apps justify it (e.g. apps/web, apps/api, packages/contracts, packages/ui). Do not move all files just to enforce a naming convention.
- Keep one authoritative schema/contract for runtime validation and type generation; share types without importing server-only code or secrets into browser bundles.
- Choose multi-tenancy only when separate organizations need access isolation. Identify tenant ownership early; make tenant isolation explicit from authentication through storage, cache, search and jobs. Read database and security references.
- Favor synchronous request/response for short operations; use durable jobs for long work or retries. Define timeout, retry, idempotency and dead-letter behavior before introducing a queue.

## Greenfield options (evaluate compatibility and existing constraints)

| Concern | Preferred choice / alternative |
| --- | --- |
| Frontend | React, TypeScript strict, Vite; use SSR/full-stack framework if SEO, initial rendering or existing stack warrants it |
| UI | Tailwind CSS, shadcn/ui, Lucide; accessible headless primitives; use existing design system first |
| Server state | TanStack Query when caching, invalidation and mutation lifecycle merit it; avoid new global state library by default |
| Backend | Hono on Cloudflare Workers for compatible edge workloads; choose existing Node/server runtime for incompatible libraries/long tasks |
| Data | PostgreSQL for richer relational workloads; D1 for compatible SQLite/edge workloads; Drizzle if supported; verify transaction/concurrency limits |
| Contracts | REST + OpenAPI + Zod or equivalent runtime validation; typed clients from the source contract |
| Identity | Established authentication provider/library using OAuth 2.0 authorization and OIDC authentication; secure sessions |
| Object storage | Cloudflare R2 when object media/storage is needed; separate environment scopes |
| Cache/config | Cloudflare KV for appropriate eventually consistent data only; never use as source of truth for strong consistency |
| Billing | Stripe or provider chosen by product, only when monetization needed |
| Tests | Vitest (unit/integration) and Playwright (E2E) or established equivalents |
| Infrastructure | Cloudflare/Wrangler, GitHub Actions; declarative configs; avoid vendor lock-in where practical |
| Observability | Structured logs and native platform monitoring; Sentry/OpenTelemetry when supported and useful |

Verify current official docs for versions, platform behavior, pricing, quotas, licensing and feature limits before selecting or changing vendors. Prefer free-first, not free-at-all-costs; show likely costs and request approval before paid dependencies.

## Cross-cutting architectural controls

- Document significant tradeoffs with concise ADRs where project convention supports them; record alternatives and migration/rollback plan.
- Enforce existing module boundaries with ESLint imports, TypeScript project references, dependency-cruiser or equivalent architecture tests; detect circular dependencies. Add controls incrementally and scope legacy violations rather than mass refactoring.
- Centralize runtime configuration with schema validation and environment-specific bindings; fail early on invalid config. Use explicit dependencies and stable interfaces.
- Prefer KISS, SOLID, DRY, YAGNI. Extract truly shared concepts, not coincidentally similar code that will diverge. Avoid premature microservices, event sourcing, CQRS and global state.
