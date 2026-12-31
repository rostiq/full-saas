-- Existing access audit is the source of notification events. Only read
-- receipts are added; no copies, changes or deletions of audit history.
CREATE INDEX app_access_audit_target_notification_idx
  ON app_access_audit(target_user_id,occurred_at DESC,operation_id DESC);
-- statement-breakpoint
CREATE TABLE app_notification_read (
  operation_id TEXT PRIMARY KEY NOT NULL REFERENCES app_access_audit(operation_id) ON DELETE RESTRICT,
  read_at INTEGER NOT NULL CHECK(typeof(read_at)='integer' AND read_at>0)
);
-- statement-breakpoint
CREATE TRIGGER app_notification_read_immutable BEFORE UPDATE ON app_notification_read
BEGIN SELECT RAISE(ABORT,'notification read receipt immutable'); END;
-- statement-breakpoint
CREATE TRIGGER app_notification_read_keep BEFORE DELETE ON app_notification_read
BEGIN SELECT RAISE(ABORT,'notification read receipt retained'); END;
