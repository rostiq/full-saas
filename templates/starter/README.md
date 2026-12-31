# __PROJECT_NAME__

FullSaaS starter: a real local React/Vite frontend and Hono Cloudflare Worker with a Drizzle/D1 health check and OpenAPI contract.

## Quick start

Use Node.js 22.14+ (24 recommended) and npm.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173. Local D1 migrations run before development starts. No credentials are needed. API: http://127.0.0.1:8787/api/health and /api/openapi.json.

## Appearance and language

Use the header controls to choose English or Ukrainian and light, dark or system theme. Preferences are stored in this browser; no account or API is required. The app initializes the saved preference before rendering. Edit packages/ui/src/brand.ts to customize the displayed name, optional local logo path, light/dark action colors and removable FullSaaS credit. Keep accessible contrast between each action color and its foreground; the same brand applies to the app and optional Storybook. Other semantic tokens live in packages/ui/src/theme.css; translated strings live in apps/web/src/features/preferences/messages.ts. The initial HTML title is the generated project name until the app loads.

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

Create with `npx full-saas@latest my-app --storybook` to add the shared UI catalog. If selected, run `npm run storybook` and see docs/storybook.md.

No authentication or payments are implemented on purpose. The only sample API exposes non-sensitive read-only readiness and the API contract. Add real server-side authentication/authorization before any private data or mutation route. Add isolated tenant scopes only when the product needs them. Use `full-saas add auth` or `full-saas add billing` after CLI installation to get an integration checklist.

For DB changes, update the Drizzle schema and add a reviewed, backward-compatible SQL migration in apps/api/migrations. Apply it to an isolated local database and verify existing data. Drizzle Kit is not installed by default; adopt it only if its dependency audit is acceptable. Never apply migrations automatically to production.

See docs/release.md for staged delivery, configuration and recovery. Production deployment is not enabled by default.
