-- Explicit local operator grant. No default, seeded, or automatic role.
CREATE TABLE app_first_administrator (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  user_id TEXT NOT NULL UNIQUE REFERENCES "user"(id) ON DELETE RESTRICT,
  granted_at INTEGER NOT NULL CHECK(typeof(granted_at)='integer' AND granted_at>0)
);
-- statement-breakpoint
CREATE TRIGGER app_first_administrator_no_update BEFORE UPDATE ON app_first_administrator
BEGIN SELECT RAISE(ABORT,'initial administrator grant is immutable'); END;
-- statement-breakpoint
CREATE TRIGGER app_first_administrator_no_delete BEFORE DELETE ON app_first_administrator
BEGIN SELECT RAISE(ABORT,'initial administrator grant is retained'); END;
