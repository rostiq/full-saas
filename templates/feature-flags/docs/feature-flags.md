# Optional deployment feature flags

Generate with `--modules feature-flags`, optionally combined with Storybook/PWA. No new provider, dependency, database or migration. Flags are server-owned deployment configuration, not an authorization mechanism or secret store. The strict shared contract lists only declared non-sensitive boolean presentation features.

By default all optional flags are disabled. To show the real localized dashboard next-steps card, add this **non-secret** setting to the local Worker configuration (`apps/api/.dev.vars`) without replacing existing values, then restart the local API:

```dotenv
FULL_SAAS_FEATURE_FLAGS='{"workspaceTips":true}'
```

Set `false` or remove the setting to disable. Missing values, malformed JSON, unknown fields, non-booleans and values over the 1024-character boundary disable optional flags; normal identity and workspace authorization are unaffected. Raw configuration is not returned, logged or exposed. The UI receives a typed snapshot only in the existing verified workspace summary (no extra request); refresh after a configuration change. Extend the shared schema and defaults, server tests and real UI implementation for each future flag. No arbitrary client-defined keys, remote flag service, automatic deployment, account targeting or admin toggle UI is provided. Enforce every permission independently on the server, regardless of a visible flag.

Tests cover malformed/default/true/false, strict response keys, actual scoped workspace sessions and localized dashboard display in the existing synthetic real browser scenario. Hosted authentication still needs separately approved configuration; flags do not activate it.
