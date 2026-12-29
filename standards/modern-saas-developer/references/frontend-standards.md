# Frontend engineering and JSX

## Mandatory reuse workflow

1. Search the codebase and existing UI catalog/storybook for the closest component, route, form, table, modal, loading state, hook, utility, query, validation schema and test.
2. Inspect the implementation and usages: props, variants, public API, style tokens, responsiveness, accessibility, and current semantics.
3. Reuse unchanged if possible; extend via compatible props/variants when requirements align; compose existing components when behavior differs. Do not add a competing wrapper that only renames an existing component.
4. Create a new component only when no existing implementation can be reused, extended or composed without muddying its responsibility. Record candidate(s) considered and why they were unsuitable in the PR/delivery note. Reuse first also applies to CSS classes, constants, types, translations, icons and error handling.
5. Review the final diff for near-duplicates and remove obsolete code only after validating usages and public contracts.

## Declarative JSX

Keep render functions readable: JSX should describe **what to render**, not implement business rules or transform large datasets.

- Move stable option arrays, configuration objects, labels/metadata, table column definitions, navigation definitions and lookup maps out of JSX. Use a module-level constant for local stable values; use existing feature config/constants or i18n files for shared values. Derive dynamic values at render time outside markup, or use selectors where shared/complex.
- Move comparisons with domain meaning and multi-part/nested boolean or ternary expressions into named predicates, derived variables or a small cohesive render helper/component. Precompute filtering, sorting, grouping, calculations and permission decisions outside JSX. Do not mutate source arrays (e.g. sort a copy).
- Use named handlers for nontrivial events and side effects. Pass data explicitly; ensure handler signatures match component contracts. Extract stateful reusable behavior into custom hooks and pure business rules into domain functions/services.
- Keep simple `items.map(item => <Item ... />)`, `isLoading && <Skeleton />`, a short ternary or a trivial closure if clearer. Do not create a separate file/hook/component for each expression or mechanically memoize all objects/handlers; profile expensive work and stabilize identities only when needed.
- Keep API transport/error mapping in a typed API/service layer; fetch server state through existing query hooks or framework data loaders. Implement loading/empty/error/success/disabled states, retries and cancellation appropriate to the request.
- Separate server state from transient UI state and URL state. Derive rather than duplicate state; lift only to the nearest common owner. Avoid effect-driven synchronization and fetching waterfalls. Use stable entity keys, not array index for mutable lists.
- Strict TypeScript: use discriminated unions where useful, validate untrusted inputs at boundaries, avoid `any`, unsafe casts, non-null assertions or broad suppressions; prefer shared/generated types.
- Use schema-backed forms, accessible validation, safe optimistic updates with rollback, and guard duplicate submissions. Preserve input on errors.
- Localize user-facing text via the existing i18n mechanism, use locale-aware dates/numbers, verify long translations and persistent language choice. Do not add an i18n dependency if the project is intentionally single-language.

### Example

Avoid:

```tsx
return (
  <>
    {users.filter(u => u.active && u.role === "admin")
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(u => <UserCard key={u.id} user={u} onClick={() => {
        setSelectedUser(u);
        setDialogOpen(true);
      }} />)}
  </>
);
```

Prefer, assuming UserCard exposes a typed onSelect(user) contract:

```tsx
const admins = selectActiveAdmins(users);
function handleSelectUser(user: User) {
  setSelectedUser(user);
  setDialogOpen(true);
}
return (
  <>
    {admins.map(user => (
      <UserCard key={user.id} user={user} onSelect={handleSelectUser} />
    ))}
  </>
);
```

Use a pure selector that copies before sorting, and choose an existing event contract instead of changing it merely to avoid a trivial closure (e.g. `onClick={() => handleSelectUser(user)}` if the existing API uses onClick()). Extract a custom hook only if cohesive and justified.

## Automated enforcement

- Follow existing formatter, TypeScript strictness, ESLint React/hooks rules and lint command; use project-appropriate complexity, nested ternary, import boundary and no-duplicate rules where useful.
- Consider SonarJS/cognitive complexity, constrained custom ESLint AST rules for large JSX literals and complex inline handlers, jscpd with actionable thresholds, Stylelint where applicable, dependency-cruiser and visual tests. Avoid blanket bans on all inline expressions/functions, arbitrary line limits or paid integrations.
- For legacy issues, baseline existing findings and gate new regressions; test custom rules with positive/negative fixtures. Add or tighten actual CI checks when in scope. A prose standard alone is not enforcement: explicitly report what remains manual.
