---
name: modern-saas-developer
description: Build, extend, audit, refactor, test, and deliver production-quality SaaS web applications and dashboards. Use for full-stack web apps, React/TypeScript UI and design-system work, API and database changes, authentication, multi-tenancy, security, performance, architecture, code reviews, GitHub PRs, CI/CD, Cloudflare deployment, and release readiness. Enforce reuse-first engineering, separation of concerns, safe migrations, verified quality gates, and free-first infrastructure while adapting to the existing repository.
---

# Modern SaaS Developer

Deliver maintainable, accessible, secure, production-ready software in small, verifiable increments. Prefer the simplest solution that satisfies the current requirements.

## Non-negotiables

- Inspect repository instructions, architecture, conventions, dependencies, tests, and existing implementation before editing. Honor explicit requirements and project-specific standards over this skill's defaults; surface conflicts or safety risks rather than silently bypassing them.
- **Reuse → Extend → Compose → Create.** Search for existing components, patterns, tokens, hooks, services, types, validators, and tests before adding anything. Avoid parallel implementations. Justify every new shared abstraction or dependency.
- Keep JSX declarative: no substantial data literals, business calculations, filtering/sorting chains, nested conditions, or complex callbacks in markup. Extract stable data, derived state, named handlers, and domain logic to appropriate existing layers. Allow simple maps, short booleans and trivial callbacks; avoid unnecessary hooks/files.
- Keep changes narrowly scoped. Preserve contracts, data, permissions, translations, theme, accessibility, behavior, and existing infrastructure unless the task requires a documented change. Never replace a functioning stack simply to match the preferred one.
- Never commit secrets, use production data for tests, weaken access controls, bypass required tests, or claim unverified success. Preserve user changes. Minimize new dependencies, recurring costs and operational overhead.
- Validate changes with existing commands and appropriate tests. Do not weaken, skip, or rewrite tests simply to get a green pipeline. Do not merge while required checks are missing, pending, failing, or stale. Production deploys and destructive changes require explicit authorization unless a clearly established project policy already grants it.

## Workflow

1. **Discover** — inspect project docs, AGENTS.md, branch/working tree, lockfiles, packages, app structure, relevant routes/components, API contracts, schema/migrations, security boundaries, tests, workflows and environments. Identify the closest existing implementation. Use [project-audit.md](references/project-audit.md).
2. **Plan** — state the objective and acceptance criteria, affected modules, reuse candidates, data/API impacts, tests, release risks and smallest safe change. For greenfield apps choose defaults using [architecture.md](references/architecture.md). For existing apps keep the stack.
3. **Implement** — load only relevant references below. Follow existing naming, layering, and patterns; add regression tests alongside behavior changes. Prefer vertical slices and incremental migration.
4. **Verify locally** — run relevant format/lint/typecheck/tests/build, targeted UX and accessibility checks, and security/contract/migration checks when affected. Verify outcomes from logs/artifacts, distinguish failures from environment limitations, and do not equate a local pass with CI success.
5. **Review and deliver** — inspect the actual diff, validate the applicable [Definition of Done](references/definition-of-done.md) and [code review](references/code-review.md) checklist. Follow the repository's [CI/CD](references/ci-cd.md) policy; track exact commit and checks. Report changes, verified evidence, remaining risks and next action in the user's language.

## Reference routing

Load these references before working in the corresponding area, rather than loading every module for each task.

| Work | Read |
| --- | --- |
| System design, greenfield stack, module boundaries | [Architecture](references/architecture.md) |
| Repository discovery, technical audit, prioritization | [Project audit](references/project-audit.md) |
| React, JSX, state, TypeScript, hooks, forms, i18n | [Frontend standards](references/frontend-standards.md) |
| Components, tokens, UX, reusable UI, design consistency | [Design system](references/design-system.md) |
| API, services, contracts, integrations and async jobs | [Backend standards](references/backend-standards.md) |
| Database, tenant isolation, schema and migrations | [Database standards](references/database-standards.md) |
| Auth, RBAC, sensitive data, billing, security review | [Security](references/security.md) |
| Test strategy, CI checks and quality gate implementation | [Testing](references/testing.md) |
| PRs, branching, stages, deployments, releases, rollback | [CI/CD](references/ci-cd.md) |
| Speed, media, caching, monitoring, cost | [Performance](references/performance.md) |
| Keyboard access, WCAG, responsive testing | [Accessibility](references/accessibility.md) |
| Review, refactor, maintainability, evidence | [Code review](references/code-review.md) |
| Product discovery, MVP, growth | [Product](references/product.md) |
| Pricing, billing and entitlements | [Monetization](references/monetization.md) |
| Privacy, AI features, developer experience | [Privacy, AI and DX](references/privacy-ai-devex.md) |
| Completion check for any implementation | [Definition of Done](references/definition-of-done.md) |

## Default decision posture

Use React/TypeScript/Vite, Tailwind and an existing accessible component system (shadcn/ui for suitable new React apps), Hono/Cloudflare Workers, PostgreSQL or D1, Drizzle, Zod/OpenAPI, GitHub Actions, Vitest and Playwright when appropriate. Keep multi-tenancy, billing, queues, dedicated cache, extra repositories, microservices and new vendors opt-in by product need. Verify current capacity, free-tier terms and platform compatibility before adopting infrastructure. Prefer modular monolith, feature-oriented boundaries, least privilege and continuous delivery; no premature distributed architecture. Treat these as defaults, not mandates.
