# __PROJECT_NAME__

FullSaaS starter: a minimal public page, real local React/Vite authentication and a protected workspace backed by a Hono Cloudflare Worker with a Drizzle/D1 health check and API contract.

## Quick start

Use Node.js 22.14+ (24 recommended) and npm.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173. Sign in to open /app; the server verifies the current local session in the protected readiness query, not just in the browser. No fake activity or business metrics. Local D1 migrations run before development starts. The local API startup creates a private random auth secret in apps/api/.dev.vars if absent; existing configuration is preserved. No cloud credentials are needed. API: http://127.0.0.1:8787/api/health and /api/openapi.json.

## First local administrator

1. Open `/register` and register your intended local account; use a unique test password.
2. In a separate terminal run `npm run auth:mailbox`. Open that account's current verification link locally. Never paste the link into logs or share it.
3. Run `npm run auth:bootstrap-admin -- your-email@example.test`, substituting the verified address. Sign in and open `/app/admin`. The command only uses local D1 and allows one initial administrator; no default role or password exists.
4. For a forgotten password, open `/forgot-password` and use the local mailbox. For optional approval mode, follow `docs/approval.md` after the first grant.

## Authoring and deployment

Read `AGENTS.md`, select existing modules and components, then add a feature under `apps/web/src/features` / `apps/api/src/features` with shared validated contracts. Create a dedicated branch and migration only when needed, test with disposable local data, run the quality gates below, and request review. See [delivery and recovery](docs/release.md) for isolated staging, readiness, reviewed migrations, local restore proof and separately approved production deployment. No hosted service is created by the generator.

## Appearance and language

Use the header controls to choose English or Ukrainian and light, dark or system theme. Preferences are stored in this browser; no account or API is required. The app initializes the saved preference before rendering. Edit packages/ui/src/brand.ts to customize the displayed name, optional local logo path, light/dark action colors, English/Ukrainian public description and removable FullSaaS docs credit (`showCredit: false`). The public home stays lightweight and separate from the FullSaaS project website. The accessible header contains real login/register routes; a verified session replaces them with the workspace/account menu. Keep accessible contrast between each action color and its foreground; the same brand applies to the app and optional Storybook. Other semantic tokens live in packages/ui/src/theme.css; translated strings live in apps/web/src/features/preferences/messages.ts. Vite builds the initial HTML title, description and Open Graph metadata from that same brand config. The current language updates the description in the browser. Rebuild after editing brand metadata; configure a canonical URL only when your real public domain is known. To enable `/privacy` or `/terms`, replace `null` in `apps/web/src/features/public/policies.ts` with the owner-approved plain-text EN/UA content for that policy. Unconfigured or blank language content remains hidden and returns the safe 404 view. Policy links are independent of the removable FullSaaS credit. No sample legal text is supplied and no provider is called.

## Structure

- apps/web: feature-oriented frontend and app composition
- apps/api: Hono routes, domain/service boundaries, DB schema and migrations
- packages/ui: shared accessible primitives and Tailwind design tokens
- packages/contracts: shared validated schemas and API contracts
- tests: unit/API, architecture and real browser smoke tests
- AGENTS.md, .agents/skills: engineering standards and references

Before adding a component, reuse, extend or compose existing ones. JSX should render rather than transform data.

## Quality

```sh
npm run verify
npx playwright install chromium
npm run test:e2e
```

The custom ESLint rules enforce selected complex JSX patterns and static workspace imports; reuse and design-system fit still require review. CI checks tests, builds, audit and browser tests. Configure required branch checks as documented in docs/release.md.

## Optional features

At creation, choose `--modules storybook` to include the shared UI catalog. The selected module list is recorded in `.full-saas/project.json`; each selected integration includes generated documentation, configuration prerequisites and limits. If selected, run `npm run storybook` and see docs/storybook.md.

Local identity API and EN/UA forms support registration with verified email, login, cookie-backed identity session, logout and transactional password recovery. Start at `/register`, `/login` or `/forgot-password`. Explicit local mode only: missing configuration or a non-loopback origin fails closed. Run `npm run auth:mailbox` locally to inspect expiring developer-only verification and recovery links, then open the link in the browser; no public mail endpoint or external delivery. Never share or commit links or `.dev.vars`. Recovery tokens arrive only in the fragment, which the UI removes before rendering and keeps only in memory for the trusted-Origin POST. Only one live reset grant is delivered per verified account; a failed claimed operation cannot be replayed. Wait until expiry for a new grant if the operation failed. Existing sessions are revoked atomically when the credential changes. Registration never grants administrative rights; a verified local account has only its own workspace access until explicitly assigned permissions. After registering and verifying your intended **local** administrator, explicitly run `npm run auth:bootstrap-admin -- your-email@example.test`. The command selects only an existing verified local credential, operates on local D1, and grants exactly one immutable initial administrator; no default passwords, remote execution or public role assignment. `GET /api/auth/admin` checks a current verified session and active administrator role, but is not a substitute for scoped authorization in future protected mutations. Production email/activation remain separate gates. The default core includes no payment, external sign-in or tenant integration; use the creation-time optional modules when required, with their generated configuration and test documentation. Use `full-saas add auth` or `full-saas add billing` after CLI installation to get an integration checklist.

Run `npm run test:e2e` with development servers stopped. It starts isolated local services using a separate disposable D1 database and a new test-only secret for each desktop/mobile project, exercises real registration/verification/login/logout/recovery, and removes only its own temporary test state. Each project retains normal provider rate limits; it never reads the developer's ordinary local mailbox or reuses a running server.

The verified local workspace includes `/app/profile`, `/app/settings` and `/app/settings/security`. Change your own display name and explicitly save account language/theme; preferences are stored on your user row, not another user's, and reapplied on subsequent verified workspace loads. The header controls also work for anonymous/browser-local appearance; saved account preferences take priority on a new verified load. Your verified email is read-only, the avatar is an initials fallback without external storage, and the security page links to the existing password recovery flow. Stale edits return a conflict rather than overwriting another update. The guarded local administration API now supports bounded `GET /api/app/admin/users` (optional opaque `cursor`) and `POST /api/app/admin/access` with a strict user ID, role, state, expected revision and UUID operation ID. Only a current, verified, active administrator can read or change the directory; registration never grants admin, self changes are forbidden and the last active administrator is protected by D1. A role/state change writes a matching immutable audit event (opaque account IDs, no emails, passwords or tokens). Suspension atomically revokes sessions and advances the credential revision, so a concurrent older login cannot survive even after reactivation. The migration preserves the immutable first-admin receipt and existing account preferences; any later UI must use these APIs, not client-side role claims. Open `/app/admin` through the Users navigation after an explicit administrator grant. The localized responsive directory uses the guarded API, paginates users, shows current account roles and states, prevents self changes, and clears its records when authorization is lost. The workspace summary returns the current server-derived administrator capability; navigation is convenience, not authorization. The equivalent protected user/role controls are available at `/app/admin/users` and `/app/admin/roles`; the legacy `/app/admin` route remains supported. The Access audit link opens `/app/admin/audit`, a read-only localized chronological history of account access transitions. Its independent `GET /api/app/admin/audit` returns at most 25 immutable events with an opaque cursor and rechecks the exact current administrator session inside the same SQL statement. It exposes account and operation IDs, role/state changes, revisions and timestamps only; no credentials, emails, names, session IDs or tenant business records. Account IDs are still sensitive administrative metadata: never share or cache the audit outside its authorized scope. The additive `0020_admin_audit_page.sql` index supports chronological pagination; apply migrations before serving the new route.

For DB changes, update the Drizzle schema and add a reviewed, backward-compatible SQL migration in apps/api/migrations. Apply it to an isolated local database and verify existing data. Drizzle Kit is not installed by default; adopt it only if its dependency audit is acceptable. Never apply migrations automatically to production.

See docs/release.md for staged delivery, configuration and recovery. Production deployment is not enabled by default.

The shared UI package includes native `TextField` with associated help and validation, `Select`, `Notice`, `LoadingState` (optional accessible skeleton), `EmptyState`, `ErrorState` with retry, and `ProblemState` for denied or unknown pages. Auth, profile, workspace and administration reuse these primitives while preserving feature-specific validation and server authorization.

The native `Dialog` and `ConfirmDialog` reuse the browser top layer, trap focus, restore the invoking control (or explicit fallback), support Escape/cancel, and disable dismissal during a pending confirmation. Access changes require explicit confirmation before the server mutation; cancellation never submits. `Toast` provides dismissible non-blocking feedback, and `ErrorBoundary` renders a non-sensitive 500-style recovery state rather than exception details.

The same guarded directory also accepts a read-only `POST /api/app/admin/users/query` with a typed search, nullable role/state filters, allowlisted sort/direction and opaque ID cursor. Search terms stay out of the URL; literal substring search is ASCII case-insensitive (non-ASCII matching is exact). Sort is deterministic, not locale-specific collation, with an ID tie-breaker; each current authorized query returns at most 25 records. Refetch from the first page when filters change or the cursor becomes unavailable.

`DataTable<Row, Sort>` and `DataPagination` provide semantic column headers, sort buttons with `aria-sort`, keyboard-focusable contained overflow and bounded page navigation. The actual administrator directory uses the typed server query, not a client-side unbounded download; search and filters submit explicitly, sort and filters restart paging, and a single selected account editor reuses the confirmed CAS mutation. After changes it re-reads the server page and keeps no stale data on permission failure.

The required CI security job runs formatting hygiene (UTF-8, LF, final newline, no trailing whitespace), then a pinned standalone Gitleaks 8.30.1 scan of complete reachable Git history and the exact tracked snapshot. It is free for private/public repositories, verifies the official binary SHA-256, does not upload findings, and fully redacts matches. A shallow checkout, unreadable history, unreviewed scanner override, formatting failure, or scanner finding fails the gate. Do not add ignore rules or rewrite history to hide leaks; investigate and rotate any actual exposed credential through the owner-approved procedure. Local Linux x64: `node scripts/check-format.mjs .` and `bash scripts/security-gate.sh .` in a full Git checkout.

The API adds a fresh server-generated `X-Request-Id` to responses and emits a minimal structured JSON event only for failed requests (fixed route/method classes, status, bounded duration, request ID). Never log URL/query/header/body/identity/exception data. The guarded auth boundary handles provider exceptions without printing their raw values; the existing recovery receipt check still determines whether a reset actually committed. These are application-level logs; any hosted platform request-log settings must be separately reviewed before activation.

`npm run test:restore` rehearses the actual pinned Wrangler/D1 local export and import into a separate empty disposable local database. It seeds only synthetic identities, verifies all applied migration records, readiness metadata, a generated synthetic credential with the existing provider hash verifier, profile/preferences, explicit administrator receipt, suspension/session revocation and immutable audit constraints after restore, and verifies the source remains unchanged. The script accepts no remote arguments and uses isolated temporary configurations with distinct random database IDs; no customer data, secrets or production backup is read or created. Real exports may contain credentials and personal data: protect them and obtain separate authorization before any hosted backup or restore.
