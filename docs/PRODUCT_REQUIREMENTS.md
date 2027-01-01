# FullSaaS product requirements

## Vision

One terminal command gives a developer or AI agent a working, universal SaaS application with all frequently repeated core modules, so they can focus on their own product's business logic. Target: a free-first, local-first, secure and accessible modular starter, not a hosted SaaS service or a mandatory third-party platform.

## Users and primary journey

- Developer: generate a new app, start it locally, select optional capabilities, customize branding and implement domain features.
- AI agent: generate the same deterministic output without prompts, read AGENTS.md and project-local skill, reuse existing modules and pass the quality gate.
- End user: register/sign in, navigate workspace, manage profile/preferences.
- Administrator: manage users, access and audit events under explicit server-side authorization.

Target journey (not a claim about v0.1.0):

```sh
npx full-saas@latest my-app
cd my-app
npm run dev
```

The app runs locally with a real local DB and real authentication without cloud accounts, external API keys or paid subscription. Local setup must explicitly and safely create the initial administrator. Local email delivery is an isolated development mechanism; real delivery, Google OAuth, storage and billing providers require separate configuration. Production must fail closed on missing required configuration and never use local-only bypasses.

## Required core modules

| Module | Expected behavior |
| --- | --- |
| Authentication | Email/password registration, login, logout, session expiry/revocation, password reset with single-use expiring tokens, safe local email workflow |
| Authorization | Default-deny roles/permissions (RBAC), protected API operations, resource ownership enforcement |
| Application shell | Responsive header, sidebar/drawer, accessible navigation, account menu |
| Dashboard | Protected workspace, real readiness and activity data or explicit empty states, no fabricated KPIs |
| Profile | Name, email, avatar fallback, editable permitted fields; external image uploads only if storage selected |
| User settings | Persisted locale and theme, account and security controls |
| Theme | Light/dark/system, brand tokens, no flicker or layout shifts |
| Localization | EN/UA, real translations and locale formatting, persistent choice, long text/mobile verified |
| Administration | User list, role/access controls, suspend/revoke access, protections against privilege escalation or last-admin lockout |
| Notifications | Accessible toast/status feedback, success/error/warning; persistent notification center is optional |
| UI primitives | Accessible forms, validation, input/select, modal/drawer, confirmation, table search/sort/filter/pagination; loading, skeleton, empty and error states |
| Error pages | 403, 404, 500 with safe recovery and no sensitive details |
| Database and API | Real D1 locally, schema/migrations and synthetic seeds, typed REST/OpenAPI with runtime validation |
| Security | Secure sessions, CSRF/rate-limit controls where applicable, secrets protection, server-side permission checks, audit trail, safe errors |
| System health | Real API/DB readiness and minimal redacted structured logs |

A module is working only when its actual user-visible workflow and negative cases pass tests, not when a placeholder page or integration checklist exists.

## Optional modules

Supported generation flags in the proposed 1.0 source; the published npm 0.1.0 package may differ. Release acceptance and provider boundaries remain subject to exact CI and owner approval:

| Flag | Purpose |
| --- | --- |
| --storybook | Component catalog, design-system stories and accessibility tooling |
| --google | Google sign-in with explicitly configured OAuth/OIDC provider |
| --multi-tenant | Explicit tenant isolation |
| --teams | Organizations, invitations and memberships (requires appropriate tenant/role model) |
| --billing | Provider checkout, subscriptions, verified webhook-derived entitlements |
| --email | Real email provider integration |
| --storage | Configurable file/object storage |
| --analytics | Privacy-conscious usage analytics |
| --webhooks | Signed, retryable, idempotent event integrations |
| --api-keys | Scoped, revocable API access |
| --feature-flags | Typed feature configuration |
| --ai | Optional LLM integration, explicit provider and cost limits |
| --pwa | Installable/offline-capable UI where appropriate |
| --notifications | Persistent notification center |
| --approval | Administrator approval before workspace access |
| --2fa | Additional authentication factor using established provider/library |

Every supported option must have a real implementation, explicit prerequisites, documented local versus external behavior, reproducible dependencies, tests, and a safe failure mode. The default app contains no unused integration dependencies, service credentials or external calls. No paid plan or cloud account may be mandatory for local core. Never provision resources automatically.

## CLI experience

Keep existing commands backwards-compatible. The 1.0 generation target (not yet published):
```sh
npx full-saas@latest my-app --storybook --google --teams --yes
```

Individual optional flags select the same validated graph as `--modules`. Existing-project `add storybook` is deferred to 1.1 by the owner on 2027-01-01 ([follow-up #62](https://github.com/rostiq/full-saas/issues/62)); selecting Storybook when generating a new app remains in 1.0. Current `add ci` installs only absent gate files and `add auth|billing` writes reviewed implementation checklists; it never silently changes project manifests or enables providers. Other runtime module additions to existing projects are outside the 1.0 generation scope; do not advertise them as supported. An optional validated `full-saas.config.json` provides equivalent repeatable configuration for agents. Non-interactive creation, --yes semantics, --no-install offline generation, module discovery, dependency/conflict validation, safe add/dry-run and actionable errors are acceptance criteria. No automatic overwriting, deletion, or migration of an existing app; preserve user-modified files and require explicit migration steps.

## Public route and application routes

| Route | Purpose |
| --- | --- |
| / | Minimal public starter home |
| /login, /register, /forgot-password | Authentication/recovery |
| /app | Protected dashboard |
| /app/profile, /app/settings, /app/settings/security | User profile, preferences and security |
| /app/admin/users, /app/admin/roles, /app/admin/audit | Protected administrative controls |
| /privacy, /terms | Customizable owner-supplied policies; never present sample legal text as approved terms |

Optional modules add routes only when enabled. The generated public home is distinct from FullSaaS's project marketing website in docs/. It is a simple, uncluttered white/light-brand screen with project name in the brand color, one short sentence, login/register links, and at most a few lines of removable FullSaaS usage/docs credit. Honor system/user theme preference. No hero sections, fake testimonials, feature grids, prices or long promotional copy. Centralize brand name, color, logo and credit setting; owner can remove attribution from the UI. Do not inject analytics/telemetry by default.

## 1.0 acceptance

- One command scaffolds and installs a runnable app; default and advertised optional combinations work from the packed CLI.
- Local end-to-end journeys for registration/login/logout/recovery, role denial, dashboard, profile/settings/admin, language/theme persistence, real DB migrations.
- Responsive keyboard-accessible interface and mobile/desktop browser tests, including long translations, layout overflow and focus states.
- Reusable components rather than duplicated controls; declarative JSX and strict TypeScript; runtime server validation and authorization.
- No mandatory paid service, no secrets committed, no external account for local core. Isolated staging and tested recovery before production.
- Documented tests and release gate; formatting/lint/typecheck, unit/integration, browser, dependency and secret checks. Storybook and additional visual/Lighthouse/MSW tooling opt-in.
- Agent receives the local skill and instructions; generated docs explain configuration, deployment, migration, test, and reuse workflow.
- npm release requires explicit owner approval; any deferred roadmap scope must be approved and documented.

This is the target specification. See ROADMAP.md and the linked issues for implementation status. FS-03 selected guarded Better Auth with local D1 and an isolated mailbox; external providers and hosted identity remain explicitly gated.
