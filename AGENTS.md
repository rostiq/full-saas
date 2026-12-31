# FullSaaS CLI development

Follow standards/modern-saas-developer/SKILL.md and relevant references. Inspect existing code, reuse existing helpers, keep JSX declarative and preserve public CLI interfaces, generated files and existing user projects. Do not overwrite existing app files, upload secrets, or provision cloud resources. Run npm run verify and npm run test:starter on the packed CLI before release; no merge until the current CI quality-gate succeeds. Production/npm publishing needs owner authorization.

## Product and workflow

- Start with [product requirements](docs/PRODUCT_REQUIREMENTS.md), [architecture](docs/ARCHITECTURE.md), and [roadmap](docs/ROADMAP.md); linked GitHub issues track acceptance and verified status. Never advertise planned functionality as shipped.
- FullSaaS must produce a real, local-first universal SaaS, not a collection of placeholder screens. Core flows work without cloud accounts; optional tools stay opt-in, and external providers require explicit configuration. No fake data, local auth bypasses in production, or shared privileged credentials.
- **Free First, SSOT, DRY, KISS, YAGNI, Reuse First.** Reuse → Extend → Compose → Create. Search existing primitives/tokens/contracts/providers/tests before adding code; justify new dependencies and abstractions. Keep brand, locales, schemas and permission policies authoritative. Keep meaningful logic, transforms and data arrays outside JSX.
- Use server-side authentication/authorization and safe migrations; test denial paths, mobile/desktop, long translations and theme states. Security and accessibility are gates for every phase. Never use real customer data for tests.
- Work in small issue-linked PRs, review actual diff, run relevant verification and report evidence. The existing quality-gate must pass on the current candidate; no bypass, self-approval of required independent review, or unauthorized merge.
- No npm publication, production release, paid spend, external credentials or cloud provisioning without separate explicit owner approval. Keep generated projects and user modifications safe. The product website is distinct from the generated minimal public home.
