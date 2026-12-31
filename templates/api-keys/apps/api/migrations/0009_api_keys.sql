-- The random bearer is never stored: only its SHA-256 hex digest.
CREATE TABLE app_api_key (
  key_id TEXT PRIMARY KEY NOT NULL,
  owner_user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
  key_digest TEXT NOT NULL UNIQUE CHECK(length(key_digest)=64 AND key_digest NOT GLOB '*[^0-9a-f]*'),
  label TEXT NOT NULL CHECK(length(label) BETWEEN 1 AND 40),
  scope TEXT NOT NULL CHECK(scope='profile:read'),
  credential_revision INTEGER NOT NULL CHECK(typeof(credential_revision)='integer' AND credential_revision>=0),
  created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>0),
  expires_at INTEGER NOT NULL CHECK(typeof(expires_at)='integer' AND expires_at-created_at=2592000000),
  revoked_at INTEGER CHECK(revoked_at IS NULL OR (typeof(revoked_at)='integer' AND revoked_at>=created_at))
);
-- statement-breakpoint
CREATE INDEX app_api_key_owner_idx ON app_api_key(owner_user_id,created_at DESC,key_id);
-- statement-breakpoint
CREATE TRIGGER app_api_key_guard_insert BEFORE INSERT ON app_api_key
BEGIN
  SELECT CASE WHEN NEW.revoked_at IS NOT NULL OR NOT EXISTS(
    SELECT 1 FROM "user" u JOIN app_account_access a ON a.user_id=u.id
    WHERE u.id=NEW.owner_user_id AND u.emailVerified=1 AND a.state='active' AND u.credential_revision=NEW.credential_revision
  ) THEN RAISE(ABORT,'invalid API key owner') END;
  SELECT CASE WHEN (SELECT count(*) FROM app_api_key WHERE owner_user_id=NEW.owner_user_id)>=20 OR
    (SELECT count(*) FROM app_api_key WHERE owner_user_id=NEW.owner_user_id AND revoked_at IS NULL
      AND credential_revision=NEW.credential_revision AND expires_at>NEW.created_at)>=5
    THEN RAISE(ABORT,'API key quota') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_api_key_revoke_only BEFORE UPDATE ON app_api_key
BEGIN
  SELECT CASE WHEN NEW.key_id IS NOT OLD.key_id OR NEW.owner_user_id IS NOT OLD.owner_user_id OR
    NEW.key_digest IS NOT OLD.key_digest OR NEW.label IS NOT OLD.label OR NEW.scope IS NOT OLD.scope OR
    NEW.credential_revision IS NOT OLD.credential_revision OR NEW.created_at IS NOT OLD.created_at OR
    NEW.expires_at IS NOT OLD.expires_at OR OLD.revoked_at IS NOT NULL OR NEW.revoked_at IS NULL
    THEN RAISE(ABORT,'API key metadata immutable') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_api_key_keep BEFORE DELETE ON app_api_key
BEGIN SELECT RAISE(ABORT,'API key history retained'); END;
