# FullSaaS roadmap — FS-01–FS-11

## Product direction

FullSaaS evolves from a minimal full-stack starter into an immediately usable, local-first universal SaaS core for developers and AI coding agents. Users implement product-specific business logic rather than rebuilding authentication, layout, settings, user administration and delivery infrastructure.

[Product requirements](PRODUCT_REQUIREMENTS.md) define the target; [Architecture](ARCHITECTURE.md) defines boundaries. Linked GitHub issues are the source of truth for progress and acceptance criteria; update them with verified evidence rather than duplicating status in multiple files.

## Verified baseline (2027-01-01)

- Published npm latest is v0.1.0 as verified on 31 December 2026. The exact published source revision is not established by registry metadata. GitHub main has completed FS-01–FS-06, including real local auth, protected workspace, persisted account settings, scoped administration and bounded server-backed UI workflows. FS-07 is verified complete; FS-08 is verified complete; FS-09 is verified complete; FS-10 is verified complete; FS-11 is preparing the 1.0.0 candidate; source changes are not equivalent to an npm release.
- FS-02 and FS-03 are verified complete in source: EN/UA, light/dark/system, scoped brand tokens, real local email/password registration, verified email, session revocation and recovery, explicit first administrator setup and browser auth tests. npm release and production activation remain separate owner-approved gates. FS-04 adds the protected app shell.
- PR [#5](https://github.com/rostiq/full-saas/pull/5) was merged after its exact head `cb7596a75e7435cdc46cf73d932f601fdaf52ef3` passed CLI, starter and quality-gate in [CI](https://github.com/rostiq/full-saas/actions/runs/52917052489). It adds opt-in Storybook and a scoped patched ws dependency. Merged into main as `732222c58b375463ff5c97d9e6aeb05341f93f46`; not published to npm. Recheck current checks before merge.
- Linked issues record exact current CI and completion evidence. Npm version/publication remains unchanged.

## Delivery sequence

| Issue | Milestone | Planning status | Prerequisites |
| --- | --- | --- | --- |
| [FS-01](https://github.com/rostiq/full-saas/issues/6) | Foundation and optional Storybook | Complete | — |
| [FS-02](https://github.com/rostiq/full-saas/issues/7) | Design system, theme and localization | Complete | FS-01 |
| [FS-03](https://github.com/rostiq/full-saas/issues/8) | Authentication and secure sessions | Complete | FS-02 |
| [FS-04](https://github.com/rostiq/full-saas/issues/9) | Application shell and dashboard | Complete | FS-02, FS-03 |
| [FS-05](https://github.com/rostiq/full-saas/issues/10) | User profile, settings and administration | Done | FS-03, FS-04 |
| [FS-06](https://github.com/rostiq/full-saas/issues/11) | Universal UI and data workflows | Done | FS-02, FS-04, FS-05 |
| [FS-07](https://github.com/rostiq/full-saas/issues/12) | Security, reliability and delivery gates | Done | FS-03, FS-05, FS-06 |
| [FS-08](https://github.com/rostiq/full-saas/issues/13) | Modular CLI and agent-friendly configuration | Done | FS-01, FS-06, FS-07 |
| [FS-09](https://github.com/rostiq/full-saas/issues/14) | Optional integrations | Done | FS-08 |
| [FS-10](https://github.com/rostiq/full-saas/issues/15) | Minimal public page, docs and demo | Done | FS-04, FS-08 |
| [FS-11](https://github.com/rostiq/full-saas/issues/16) | FullSaaS 1.0 release readiness | In progress | FS-01–FS-10 |

Security, accessibility, performance, privacy and test coverage are cross-cutting gates from FS-01, not work postponed until FS-07. Implement vertical slices in small PRs; dependencies are ordering guides, not permission to weaken earlier gates. FS-09 is an integration epic: validate and ship each supported module separately. If a 1.0 scope adjustment is needed, record the proposed deferral and obtain owner approval; never advertise unimplemented flags.

## Approved 1.0 scope adjustment

On 2027-01-01 the owner deferred existing-project Storybook installation to 1.1 ([#62](https://github.com/rostiq/full-saas/issues/62)). The 1.0 generation flag, component catalog and tests remain supported. No silent edits to existing manifests or lockfiles.

## Release checkpoints

1. **Foundation** — PR #5 merged; complete docs review and issue backlog.
2. **Usable local core** — FS-02–FS-06 with real authentication, preferences, protected workspace, admin operations and reusable UI.
3. **Reliable modular starter** — FS-07–FS-08 with security and repeatable module composition verified.
4. **Integrations and 1.0** — FS-09–FS-11, fully documented, tested release candidate.

## Operating procedure

- Take the next unblocked issue; read requirements, architecture, AGENTS.md and relevant skill references. Record small acceptance criteria and an ADR when a substantial design decision is needed.
- Use short-lived branches, a focused PR with issue reference, review, tests and stable quality-gate. Do not merge without current checks and authorization.
- Run `npm run verify` and `npm run test:starter` on the packed CLI; for generated apps run `npm run verify` and `npm run test:e2e`. Test default and affected module combinations.
- No automatic creation of paid services, cloud resources, external credentials or public deployments. Staging is opt-in and isolated. npm publication or production release requires separate explicit owner authorization.
- Completion requires observable behavior, test evidence and updated docs. A checklist, placeholder, build-only test, or unmerged PR is not a completed feature.
