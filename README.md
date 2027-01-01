# FullSaaS

**From zero to production.** A free-first starter generator and AI-friendly engineering standards.

Published npm package: **0.1.0** (foundation and integration checklists). The newer GitHub source is the **1.0.0 candidate**, with real local auth and optional modules; it is not yet published to npm.

Install the published CLI from npm:

```sh
npx full-saas@0.1.0 my-app
cd my-app
npm run dev
```

FullSaaS requires Node 22.14+ (Node 24 recommended). To test from source:

```sh
git clone https://github.com/rostiq/full-saas.git
cd full-saas
npm ci
npm run build
node dist/cli.js demo-app
cd demo-app
npm run dev
```

For the current source demo, open http://127.0.0.1:5173 after startup. Follow the generated [local setup, first administrator and authoring guide](templates/starter/README.md), [module matrix](docs/INTEGRATIONS.md), and [delivery/recovery guide](templates/starter/docs/release.md); no cloud resources are provisioned by creation.

Optional: add `--storybook` to the creation command for a local component catalog, then run `npm run storybook` (http://127.0.0.1:6006). Its build is included in the generated project's quality gate.

Default creation installs locked npm workspace dependencies; pass `--no-install` to generate offline and install later. No GitHub repository, cloud resource, payment or production deployment is automatically created. Existing paths are refused.

## Starter stack

React, strict TypeScript, Vite, Tailwind, Lucide, reusable UI primitives, Hono/Cloudflare Workers, Zod/OpenAPI, D1/Drizzle ORM, Vitest and Playwright. Local development uses a real local D1 database and does not need a Cloudflare account. The current GitHub source includes real local core authentication; external sign-in, billing, multi-tenancy and other integrations are opt-in. The published npm version is still 0.1.0; source changes do not update it. npm workspaces avoid requiring pnpm or Turborepo in the first release.

## CLI

| Command | Behavior |
| --- | --- |
| `full-saas my-app [--no-install] [--storybook]` | Create a new application |
| `full-saas init` | Install local engineering skill and AGENTS.md without overwriting existing files |
| `full-saas doctor` | Static setup audit; not an actual CI or permission assessment |
| `full-saas verify` | Run the project's verify and browser test scripts after checking required script names |
| `full-saas update` | Update unchanged managed standards, preserve edited or intentionally deleted files |
| `full-saas add ci` | Add complete CI workflow and required formatting/security gate scripts to compatible app |
| `full-saas add auth\|billing` | Add provider integration checklist (not executable auth/payment code) |
| `full-saas export codex\|cursor\|claude` | Install rule files without overriding existing agent instructions |

### Source CLI: deterministic creation plan and JSON configuration

The following commands are implemented in GitHub source; use the local built CLI until a separate npm release is approved. Existing published version/features are not changed by source merges.

```sh
node dist/cli.js create my-app --modules storybook --no-install --yes
node dist/cli.js create --config app.json --dry-run --json
```

Example `app.json`:

```json
{"schemaVersion":1,"name":"my-app","modules":["storybook"],"install":false}
```

Core is mandatory; the selectable optional generation modules are Storybook, PWA, feature flags, notifications, private small-file storage, scoped API keys, local usage analytics, signed webhook receipts, Google sign-in, isolated workspaces, teams, administrator approval, two-factor authentication, explicit local transactional email delivery, test-mode Stripe billing and local-only AI, all depending on core. Combine them with `--modules storybook,pwa`, or choose PWA on its own with `--modules pwa`. PWA adds no npm dependency and never caches private or API data; see the generated docs/pwa.md. Select `--modules feature-flags` for explicitly declared server-owned presentation flags with a real localized dashboard widget; no new dependency, database or authorization bypass. See generated docs/feature-flags.md. Select `--modules notifications` for an authenticated in-app inbox derived from actual account access audit and read receipts; explicit D1 migration, no external service. See generated docs/notifications.md. Select `--modules storage` for bounded private local D1 file storage; no public bucket or new service, explicit migration and strict per-account scope. See generated docs/storage.md. Select `--modules api-keys` for one-time local read-only profile tokens with expiry, revocation and digest-only storage. See generated docs/api-keys.md. Select `--modules analytics` for administrator-only daily aggregate successful request counts without personal identifiers or tracking services. See generated docs/analytics.md. Select `--modules webhooks` for signed, replay-safe incoming local integration status receipts with explicit secret configuration and administrator-only inspection. See generated docs/webhooks.md. Select `--modules google` for a configured, local Google OIDC code flow with explicit activation and isolated identities. See generated docs/google.md. Select `--modules multi-tenant` for explicit workspace ownership, membership-scoped SQL and isolated tenant notes. See generated docs/multi-tenant.md. Select `--modules teams` (includes multi-tenant) for scoped invitations and audited team membership changes. See generated docs/teams.md. Select `--modules approval` to require explicit administrator activation after identity verification, reusing the existing account access audit and session guard. Select `--modules 2fa` for local password-account TOTP and one-use backup codes, with credential-bound challenges, encrypted secrets and session revocation; see generated docs/two-factor.md. Select `--modules email` to deliver a selected current local auth message through the Resend API to an explicitly configured single development inbox; dry-run first, no external calls by default. See generated docs/email.md. Select `--modules billing` for explicitly configured test-only Stripe Checkout and signed webhook-derived entitlement state; no actual charges, no default external calls. See generated docs/billing.md. Select `--modules ai` for an explicitly pinned local-only Ollama model, bounded typed prompts, resource quotas and no default external calls; see generated docs/ai.md. See generated docs/approval.md. The module resolver rejects unknown/duplicate selections and incompatible module declarations. Every optional module also has an individual flag, e.g. `--storybook --google --teams` is equivalent to `--modules storybook,google,teams`; use one selection style, not both. Config accepts only the declared fields and version; CLI and config may be combined only when explicit overlapping choices agree. No credentials or arbitrary template paths are accepted. The default is non-interactive; `--yes` explicitly selects that behavior. For a real terminal, run `node dist/cli.js create --interactive` to choose a missing name, optional modules and installation preferences. Explicit flag/config values are not prompted again; actual creation requires confirmation, cancellation or invalid input writes nothing. Interactive dry-run uses the same deterministic planner; prompts go to stderr, JSON stays on stdout. Never combine `--interactive` with `--yes`. `--no-install` generates offline with the bundled lockfile. `--dry-run` never writes files or installs anything; add `--json` for a deterministic file list with SHA-256 digests and intended installation command. File bytes are rendered by the same planner as actual creation. Existing destinations are refused. Generated `.full-saas/project.json` records the actual modules, separate from the managed standards manifest.

For existing projects, `add ci --dry-run --json` reports all candidate paths and expected hashes as create, unchanged or conflict. A real add first preflights every file; if any existing file differs or is unsafe it refuses all writes. Repeated identical adds are no-ops. The CI add includes its required formatting and security scripts and validates the npm lockfile plus the existing verify/test:e2e script declarations; it does not execute them or change branch protection. `add auth` and `add billing` are review checklists only, not runtime integrations, and support the same preview/conflict rules. Storybook modifies dependency manifests and the lockfile; select it at creation. The owner-approved existing-project `add storybook` upgrade is deferred to 1.1 ([#62](https://github.com/rostiq/full-saas/issues/62)). Migrating an already edited project requires separately reviewing the dependency changes, lockfile and existing UI files; the CLI does not overwrite those artifacts. No existing files are replaced or deleted.

Run commands from the target project's root except creation. `update` only changes FullSaaS-managed standards with unchanged content hashes. Application code is never auto-migrated.

## Governance

- Reuse → Extend → Compose → Create; design tokens and shared UI.
- Declarative JSX; strict types; explicit domain and workspace boundaries.
- Lint rules catch selected inline data transforms, large literals, nested ternaries, complex handlers and cross-workspace imports. Manual review still matters for reuse, UI consistency and architectural intent.
- CI quality gate combines lint/typecheck, tests, build, dependency audit and desktop/mobile E2E. Configure repository branch protection to require the gate; no merge with pending/failing checks.
- Isolated staging workflow opt-in; production requires owner approval and tested recovery. No live cloud provisioning by default.
- Project-local skill covers engineering, product discovery, monetization, privacy, optional AI, developer experience and release checks.

## Product direction and roadmap

The published v0.1.0 starter is a working local readiness app. The 1.0.0 source candidate implements the universal local-first SaaS core and optional generation modules documented above. Publication remains a separate owner-approved release; planned features are not available until implemented, tested and released.

- [Product requirements](docs/PRODUCT_REQUIREMENTS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Roadmap and GitHub issues (FS-01–FS-11)](docs/ROADMAP.md)

## Project website

The static project landing page lives in `docs/index.html` with local CSS and JavaScript. It can be hosted without a build step. For GitHub Pages, publish from `main` / `docs`; for Cloudflare Pages, use `docs` as the output folder with no build command. No changes to the CLI or cloud database are required.

## Development and release

```sh
npm ci
npm run verify
npm run test:starter
npm pack --dry-run
```

The starter smoke test builds the CLI, creates and installs a generated application, runs the quality commands and browser tests; install Chromium first when required. First npm publication and subsequent protected trusted publishing need an authorized npm owner. See docs/publish.md.

MIT. All sample code is original. Dependencies have their own licenses.
