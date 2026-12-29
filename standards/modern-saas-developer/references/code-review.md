# Code review and safe refactoring

Review the actual diff and relevant existing behavior. Avoid speculative findings or generic style comments.

1. Check scope and correctness against acceptance criteria, existing contracts, UX and user data. Check unintended deletions, config/environment changes and unrelated diffs.
2. Search for duplicated components/hooks/styles/types/validators/services, compare closest existing candidates and confirm reuse/extend/compose/create rationale. Identify logic/data-heavy JSX, nested conditions, mutable data transforms, unsafe types, stale state/effects, unnecessary re-renders or abstractions.
3. Check architecture import boundaries, module responsibility, domain/IO separation, authorization at server boundary, validation, error handling and edge cases. Check tenant scope, SQL integrity, idempotency, migration safety and storage/cache isolation as applicable.
4. Assess accessibility, translations and meaningful loading/error/empty states; inspect actual screenshots if UI changed, not just source.
5. Verify regression tests cover the changed behavior and negative cases; review logs, CI status and exact revision. Check bundle/DB/security impacts against existing budgets.
6. Remove genuinely dead code only after search, tests and compatibility check. Avoid mass file moves, reformatting, speculative renames, forced framework adoption and unnecessary dependency upgrades.
7. Report findings in severity order with file/line, concrete failure mode, impact and minimal actionable fix. Mark verified blockers vs questions/suggestions. Prefer demonstrable defects over hypothetical risks. If none, state scope and remaining testing limitations.

## PR body evidence

- Summary and acceptance criteria.
- Existing components/helpers reused; rationale for necessary new shared items.
- API/schema/permissions/i18n and migration impact, if any.
- Test commands/results; visual before/after when meaningful.
- Remaining risks, rollout/rollback notes and manual checks.
- No sensitive logs, customer data or screenshots of real private records.

Enforce project-specific CI quality gates when available; never equate a review checklist with actual automatic prevention. Do not approve or merge unless authorized and gates are satisfied.
