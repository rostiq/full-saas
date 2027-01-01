# Changelog

## 1.0.0 candidate (unreleased; not published)

- Local-first core: locked workspace, guarded email/password registration and recovery, real local D1, explicit first-administrator grant, verified sessions, server authorization, profile, language and light/dark/system preferences.
- Accessible shared UI, responsive workspace and admin directory, bounded server-side sorting/search/filter/paging, read-only access audit, configured public policies, minimal brand-driven public home and safe error states.
- Deterministic CLI generation, configuration, dry-run file hashes, offline generation, optional interactive creation, managed agent standards and conflict-preserving additions. Optional runtime modules are selected at generation.
- Optional source modules: Storybook, PWA, server flags, notifications, private local storage, scoped API keys, privacy-conscious analytics, signed webhooks, Google OAuth, isolated tenants and teams, administrator approval, local TOTP/backup codes, explicit local email delivery, test-mode billing, local-only bounded AI.
- Delivery: quality gates, dependency and secret scanning, isolated staging, local synthetic D1 backup/restore, read-only release proposals and exact-artifact release verification.

Provider integrations are opt-in and require their documented configuration. No actual payment, external account, cloud deployment or npm publication is implied. The published version remains 0.1.0 until the owner separately approves a reviewed candidate. Existing-project Storybook installation is owner-approved for deferral to 1.1 ([#62](https://github.com/rostiq/full-saas/issues/62)); generation remains supported. Pending acceptance evidence is tracked in [FS-11](https://github.com/rostiq/full-saas/issues/16).
