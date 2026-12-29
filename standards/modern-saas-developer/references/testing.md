# Test strategy and quality gates

## Inspect and choose

Run the existing package manager and repository-defined scripts using the lockfile. Do not introduce a duplicate test stack. Use Vitest or established unit/integration tooling and Playwright or existing E2E tools when appropriate. Avoid bootstrapping tests unrelated to the change, but add a focused regression test for bugs.

| Change/risk | Evidence |
| --- | --- |
| Pure domain logic or formatting | Unit tests for typical, edge and invalid cases |
| Component behavior/form | Existing component tests or browser evidence; accessible user-visible assertions |
| API and auth | Integration tests using realistic middleware/contracts, success and denial cases |
| Schema/migration | Apply to isolated previous-schema DB, verify preserved data/invariants and old/new compatibility |
| Critical user journeys | E2E on preview/staging with synthetic data, login, navigation, key writes and errors |
| UI consistency | Visual checks at mobile/desktop; targeted screenshot regression if configured |
| Tenant/security | Negative tests for unauthenticated, wrong-role, wrong-tenant, invalid input, tampering and replay as relevant |
| Performance | Before/after measurements with comparable conditions; budget checks if available |

- Test public observable behavior, not private implementation details. Use deterministic time, bounded retries, seeded fixtures, isolated workers/accounts, cleanup, and no production data/side effects.
- Avoid arbitrary sleeps; wait for observable UI/network/health conditions. Mock unstable external boundaries for deterministic tests; keep integration tests for true contracts. Do not mask flaky tests with blanket retries; investigate and fix or explicitly quarantine with owner, expiry and visibility without bypassing required gates.
- Use visual baselines reviewed in the PR, stable screenshots, meaningful viewport variants and accessibility scans where supported.
- Run formatting check, lint, typecheck, relevant unit/integration tests, build and E2E/security/architecture/contract checks appropriate to changed areas. Set coverage/complexity/duplication budgets against repo baseline where useful, focusing on critical paths rather than arbitrary universal percentages.
- Implement quality gates via existing CI and config when requested/in scope. Suggested additions: ESLint strictness/React rules, SonarJS, architecture import checks, jscpd, Stylelint, dependency/security/secret scanning, Playwright; select compatible tools, verify availability and cost, baseline legacy issues and fail new violations. Add test cases for new lint/architecture rules.
- Ensure required check names remain stable even when path filters skip jobs. Verify all relevant jobs ran on the exact merge candidate commit. Distinguish passing, failing, skipped, pending and not run. Unknown or skipped required checks do not count as successful unless the project explicitly defines an unaffected-path pass and the aggregate gate verifies it.
- Do not change failing tests to assert broken behavior or disable rules to pass CI. Report failures accurately; fix relevant causes and flag independent pre-existing failures with evidence.
