# Definition of Done

Before declaring work complete, assess all applicable items. Record verified evidence; mark non-applicable items with brief reason where ambiguity exists. For blocked checks, report blocker and remaining validation; do not claim fully verified completion.

## Implementation
- [ ] Objective and acceptance criteria met; change minimal and consistent with current architecture.
- [ ] Search/reuse performed for UI, styles, domain logic, hooks, constants, types, APIs and tests. Any new shared abstraction/component/dependency has concrete justification.
- [ ] Declarative JSX; complex data/conditions/functions separated appropriately; no gratuitous files/hooks/memoization.
- [ ] Module boundaries, type safety, input validation and error handling maintained; no unjustified technical debt, secrets, unrelated changes or broken public contracts.
- [ ] Existing data, functionality, auth/roles, tenant isolation, translations and preferences preserved. Migration and recovery plans tested when relevant.
- [ ] UI loading/empty/error/disabled states, responsiveness, keyboard access, contrast, theme and meaningful visual changes verified as applicable.
- [ ] Performance and security not regressed based on applicable evidence; cost and dependency effects assessed.
- [ ] Tests and docs/contracts/config updated where needed; actual diff reviewed.

## Verification
- [ ] Relevant formatting, lint, typecheck, unit/integration, build, E2E, architecture/security, contract/migration, visual and accessibility checks passed where applicable.
- [ ] PR evidence reflects actual results; failures, unrun checks and pre-existing issues disclosed. No tests weakened or bypassed.
- [ ] If merge is requested: authorization, branch protection/reviews, exact candidate commit and all required CI checks verified successful.
- [ ] If staging is requested: deployed revision verified, health/smoke and relevant E2E passed on staging.
- [ ] If production is requested: release authorization and stage evidence verified; deployment/migration/rollback plan approved; post-deploy health and relevant safe workflows verified.
- [ ] If blocked: stop before unsafe merge/deploy; list remaining steps and who/what must unblock them.

Use a concise final response in the user's language: delivered changes, evidence (commands/results and PR/stage links where real), limitations, decisions, and next action. Only call a PR merged, staging healthy, or prod released when observed.
