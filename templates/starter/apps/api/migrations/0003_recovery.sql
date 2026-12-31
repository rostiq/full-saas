-- Recovery authorization is independent of the provider token lifecycle.
CREATE TABLE auth_recovery_grant (
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  operation_id TEXT NOT NULL UNIQUE,
  token_digest TEXT NOT NULL UNIQUE CHECK(length(token_digest)=64),
  credential_revision INTEGER NOT NULL CHECK(credential_revision BETWEEN 0 AND 9007199254740991),
  expires_at INTEGER NOT NULL CHECK(typeof(expires_at)='integer' AND expires_at>0),
  state TEXT NOT NULL CHECK(state IN ('pending','claimed','consumed'))
);
-- statement-breakpoint
ALTER TABLE account ADD COLUMN recovery_operation_id TEXT;
-- statement-breakpoint
CREATE TRIGGER auth_recovery_guard BEFORE UPDATE OF password ON account
WHEN OLD.providerId='credential' AND NEW.password IS NOT OLD.password
BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM auth_recovery_grant g JOIN "user" u ON u.id=g.user_id
    WHERE g.user_id=OLD.userId AND g.operation_id=NEW.recovery_operation_id
      AND NEW.recovery_operation_id IS NOT OLD.recovery_operation_id
      AND g.state='claimed' AND g.expires_at>CAST(unixepoch('subsec')*1000 AS INTEGER)
      AND g.credential_revision=u.credential_revision AND u.emailVerified=1
  ) THEN RAISE(ABORT,'invalid recovery grant') END;
END;
-- statement-breakpoint
-- This terminal marker is part of the same D1 statement as the password update
-- and the existing credential revision/session revocation trigger.
CREATE TRIGGER auth_recovery_complete AFTER UPDATE OF password ON account
WHEN OLD.providerId='credential' AND NEW.password IS NOT OLD.password
BEGIN
  UPDATE auth_recovery_grant SET state='consumed'
    WHERE user_id=NEW.userId AND operation_id=NEW.recovery_operation_id AND state='claimed';
END;
