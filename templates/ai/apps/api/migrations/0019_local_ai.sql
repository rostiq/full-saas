-- Local inference resource receipts: never persist prompts, answers or model thoughts.
CREATE TABLE app_ai_run(
  run_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user"(id),
  created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>0),
  lease_until INTEGER NOT NULL CHECK(typeof(lease_until)='integer' AND lease_until>created_at),
  state TEXT NOT NULL CHECK(state IN('reserved','succeeded','failed')),
  finished_at INTEGER CHECK(finished_at IS NULL OR (typeof(finished_at)='integer' AND finished_at>=created_at)),
  prompt_tokens INTEGER CHECK(prompt_tokens IS NULL OR (typeof(prompt_tokens)='integer' AND prompt_tokens BETWEEN 1 AND 2048)),
  output_tokens INTEGER CHECK(output_tokens IS NULL OR (typeof(output_tokens)='integer' AND output_tokens BETWEEN 1 AND 256)),
  CHECK((state='reserved' AND finished_at IS NULL AND prompt_tokens IS NULL AND output_tokens IS NULL)
    OR (state='failed' AND finished_at IS NOT NULL AND prompt_tokens IS NULL AND output_tokens IS NULL)
    OR (state='succeeded' AND finished_at IS NOT NULL AND prompt_tokens IS NOT NULL AND output_tokens IS NOT NULL))
);
-- statement-breakpoint
CREATE INDEX app_ai_user_window ON app_ai_run(user_id,created_at);
-- statement-breakpoint
CREATE INDEX app_ai_global_window ON app_ai_run(created_at);
-- statement-breakpoint
CREATE TRIGGER app_ai_run_initial BEFORE INSERT ON app_ai_run WHEN NEW.state<>'reserved'
BEGIN SELECT RAISE(ABORT,'inference must be reserved'); END;
-- statement-breakpoint
CREATE TRIGGER app_ai_run_transition BEFORE UPDATE ON app_ai_run
WHEN OLD.state<>'reserved' OR NEW.state NOT IN('succeeded','failed') OR NEW.run_id IS NOT OLD.run_id
  OR NEW.user_id IS NOT OLD.user_id OR NEW.created_at IS NOT OLD.created_at OR NEW.lease_until IS NOT OLD.lease_until
BEGIN SELECT RAISE(ABORT,'inference receipt immutable'); END;
-- statement-breakpoint
CREATE TRIGGER app_ai_run_no_delete BEFORE DELETE ON app_ai_run BEGIN SELECT RAISE(ABORT,'inference receipt immutable'); END;
