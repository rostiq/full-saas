# Database and data lifecycle

## Data integrity

- Choose relational schema and transaction semantics based on real workflows; preserve the existing production database and media storage unless explicitly migrating. Avoid choosing D1 or PostgreSQL solely by popularity. Verify features and limits for the actual database.
- Define primary keys, required fields, unique and foreign-key constraints, appropriate check constraints, and explicit deletion behavior. Keep validation in both application and DB where feasible. Model time zones and money precisely; do not use binary floating-point for exact money.
- Use parameterized SQL/ORM query builders, explicit projection and bounded pagination. Add indexes based on query patterns, tenant scopes, filtering/order and actual plans. Avoid redundant indexes, N+1 queries and unbounded results.
- Enforce tenant ownership server-side and in queries (including related objects, bulk writes, search, reports, exports). Include tenant scope in unique constraints/composite foreign keys where appropriate; use row-level security where supported as defense in depth and test it. Never trust a tenant ID from the browser without membership verification.
- Establish least-privilege DB credentials and environment-scoped storage. Cache keys, file prefixes, search and job payloads must be tenant-aware; avoid direct object access without authorization.
- Use atomic writes and transactions for related changes, handle unique conflicts/concurrency correctly, and test using the real DB engine or faithful isolated environment.

## Safe migrations

1. Inspect schema history, migration tooling, production/staging differences, row counts and constraints. Identify locks, long writes, incompatible readers/writers and backfill needs.
2. Prefer expand → migrate/backfill → contract across separate releases. Add nullable/default-compatible fields and indexes safely; deploy backward-compatible code; backfill in bounded resumable batches; validate completeness and consistency; switch reads/writes; remove old data only after compatibility and recovery are proven and explicit authorization exists.
3. Test migration from the actual previous schema with representative synthetic data, including old/new app compatibility and constraint collisions. Rehearse on isolated stage and inspect expected schema and data invariants. Do not run unreviewed destructive scripts against production.
4. Back up before irreversible changes; distinguish app rollback from DB rollback. Verify backup/restore options, recovery objectives and practical restore procedure. Never claim recoveryability based only on backup creation. Design forward fixes for irreversible migrations.
5. Require production authorization under the release policy. Check environment identity and DB binding before execution; coordinate deployment order, monitor locks/errors and validate data after migration.

Record critical state changes in an audit trail with actor, tenant, action, resource, time and relevant redacted metadata. Define retention and privacy requirements; avoid sensitive values in logs. Do not auto-delete production records, media or historical audit data.
