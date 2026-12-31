# Project engineering rules

Use the repository-local skill at `.agents/skills/modern-saas-developer/SKILL.md`. Read its relevant references before architecture, UI, API, security, database, testing or delivery work.

- Inspect existing code and conventions first. Reuse → Extend → Compose → Create. Justify new shared components, dependencies, abstractions and design tokens.
- Keep JSX declarative. Define substantial arrays/objects, filtering, sorting, complex predicates and handlers outside JSX. Allow simple maps and short expressions. Keep business logic and IO separate from views.
- Preserve existing contracts, data, permissions and UX. Strict TypeScript, runtime validation, server-side authorization and tenant scoping when applicable. No secrets or production test data.
- Run the repository quality gates; fix regressions rather than suppress checks. Do not merge until all required checks for the current commit pass and merge is authorized.
- Production is gated by explicit owner approval; verify staging and migration/recovery readiness first.
- Keep infrastructure free-first and optional modules opt-in. Do not incur paid spend or provision cloud resources without approval.

For the FullSaaS starter run `npm run verify` and `npm run test:e2e`; for an existing project use its documented commands. Report actual evidence, missing checks, limitations and rollout risks.

## Shared SaaS engineering conventions

- Apply SSOT, DRY, KISS, YAGNI and Free First. Centralize shared brand/theme tokens, translation catalogs, runtime contracts and permission policies; add abstractions only for genuine reuse.
- Keep common workflows functional and secure: use established identity libraries, server-side permission checks, safe migrations and real local data rather than fake success. Integrations require explicit configuration; never carry local-only credential or authorization shortcuts into production.
- Discover existing modules and public exports before adding components. Test narrow layouts, long localized labels, themes, keyboard paths, and permission-denied cases. No unnecessary external services or telemetry.
