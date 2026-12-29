# Project discovery and audit

## Discovery checklist

- Inspect `AGENTS.md` and project docs, current Git status/branch, lockfiles, scripts, manifests, config/env schema (not secret values), entry points and module boundaries.
- Locate existing UI primitives, Storybook/catalog, tokens/styles, shared hooks/utils/constants/types, locales, feature modules, routes/services, validators/contracts, data models/migrations, auth and tenant checks.
- Inspect relevant tests, workflows, required checks, branch protection/rulesets, environments, deployment/monitoring and recovery docs; verify current state using available authorized tools. Do not infer prod health from old logs.
- Identify project conventions and constraints: current stack, free-tier budget, owner release approval policy, languages, browser/device support, current data/media storage, performance and accessibility priorities.
- Search actual usage including dynamic imports, aliases and public exports before changing shared APIs or deleting code. Preserve uncommitted changes; do not overwrite other contributors.

## Audit and prioritization

Assess severity × likelihood × user/business impact × effort. Prioritize security/data loss/tenant leaks and broken critical flows, then CI/release safety, reliability/performance, high-impact UX/accessibility, maintainability and cleanup. Avoid inventing findings: cite concrete files/lines, observed behavior, exact log or measurement. Collect baseline counts and reproduce issues where possible.

- **Architecture:** dependency cycles, misplaced domain logic, contract drift, duplicated modules, unnecessary state/abstractions.
- **Frontend:** duplicated design-system components/tokens, large inline JSX data/logic, inaccessible custom widgets, inconsistent states, broken responsiveness, i18n, performance.
- **Backend/data:** validation and auth, tenant-scoped queries, errors, N+1, indexes, migrations, concurrency/idempotency, retention/restore.
- **Delivery:** unprotected main, missing or stale required checks, flaky tests, privileged PR jobs, non-isolated stages, unsafe migrations and promotion/rollback gaps.
- **Security/cost/operations:** secrets, dependencies, permissions, logs, quotas, recurring expenses, monitoring and recovery.

Return a small prioritized plan with impact, evidence, acceptance criteria, dependencies, implementation scope and verification. Split into reviewable PRs instead of changing everything at once. For legacy code, keep current behavior and establish a baseline; prevent new violations before gradual cleanup. Never modify production or share sensitive details merely to conduct an audit.
