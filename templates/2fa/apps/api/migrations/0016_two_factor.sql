-- Opt-in Better Auth TOTP and backup-code storage. Only the pinned provider
-- encrypts the actual secrets. Never expose these tables through a public API.
ALTER TABLE "user" ADD COLUMN twoFactorEnabled INTEGER NOT NULL DEFAULT 0 CHECK(twoFactorEnabled IN(0,1));
-- statement-breakpoint
CREATE TABLE "twoFactor"(
  id TEXT PRIMARY KEY NOT NULL,
  secret TEXT NOT NULL,
  backupCodes TEXT NOT NULL,
  userId TEXT NOT NULL UNIQUE REFERENCES "user"(id) ON DELETE CASCADE,
  verified INTEGER NOT NULL DEFAULT 1 CHECK(verified IN(0,1)),
  failedVerificationCount INTEGER NOT NULL DEFAULT 0 CHECK(failedVerificationCount>=0),
  lockedUntil DATE
);
-- statement-breakpoint
CREATE TABLE app_two_factor_operation(
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  session_id TEXT NOT NULL,
  credential_revision INTEGER NOT NULL CHECK(credential_revision BETWEEN 0 AND 9007199254740991),
  operation_id TEXT NOT NULL UNIQUE,
  purpose TEXT NOT NULL CHECK(purpose IN('setup','confirm','disable')),
  created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>0)
);
-- statement-breakpoint
CREATE TABLE app_two_factor_enrollment(
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  credential_revision INTEGER NOT NULL CHECK(credential_revision BETWEEN 0 AND 9007199254740991)
);
-- statement-breakpoint
CREATE TABLE app_two_factor_challenge(
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  digest TEXT NOT NULL UNIQUE CHECK(length(digest)=64 AND digest NOT GLOB '*[^0-9a-f]*'),
  credential_revision INTEGER NOT NULL CHECK(credential_revision BETWEEN 0 AND 9007199254740991),
  expires_at INTEGER NOT NULL CHECK(typeof(expires_at)='integer' AND expires_at>0)
);
-- statement-breakpoint
-- Bound replay to the provider acceptance window; alternating current and
-- adjacent-window codes cannot bypass a one-row last-code check. Only keyed
-- digests are retained; expired rows are pruned before accepting another proof.
CREATE TABLE app_two_factor_replay(
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  digest TEXT NOT NULL CHECK(length(digest)=64 AND digest NOT GLOB '*[^0-9a-f]*'),
  expires_at INTEGER NOT NULL CHECK(typeof(expires_at)='integer' AND expires_at>0),
  PRIMARY KEY(user_id,digest)
);
-- statement-breakpoint
CREATE TRIGGER app_two_factor_transition_guard BEFORE UPDATE OF twoFactorEnabled ON "user"
WHEN OLD.twoFactorEnabled IS NOT NEW.twoFactorEnabled
BEGIN
  SELECT CASE WHEN NOT EXISTS(
    SELECT 1 FROM app_two_factor_operation g JOIN session s ON s.id=g.session_id AND s.userId=g.user_id
      JOIN app_account_access a ON a.user_id=g.user_id
    WHERE g.user_id=OLD.id AND g.credential_revision=OLD.credential_revision
      AND g.purpose=CASE WHEN NEW.twoFactorEnabled=1 THEN 'confirm' ELSE 'disable' END
      AND a.state='active' AND OLD.emailVerified=1 AND julianday(s.expiresAt)>julianday('now')
      AND EXISTS(SELECT 1 FROM account WHERE userId=OLD.id AND providerId='credential' AND password IS NOT NULL)
  ) THEN RAISE(ABORT,'two factor transition not authorized') END;
  SELECT CASE WHEN NEW.twoFactorEnabled=1 AND NOT EXISTS(
    SELECT 1 FROM app_two_factor_enrollment e JOIN "twoFactor" f ON f.userId=e.user_id
    WHERE e.user_id=OLD.id AND e.credential_revision=OLD.credential_revision AND f.verified=0
  ) THEN RAISE(ABORT,'two factor enrollment unavailable') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_two_factor_state_revoke AFTER UPDATE OF twoFactorEnabled ON "user"
WHEN OLD.twoFactorEnabled IS NOT NEW.twoFactorEnabled
BEGIN
  -- These state changes are part of the same D1 statement as user activation
  -- or deactivation; any provider follow-up is idempotent.
  UPDATE "twoFactor" SET verified=1 WHERE userId=NEW.id AND NEW.twoFactorEnabled=1;
  DELETE FROM "twoFactor" WHERE userId=NEW.id AND NEW.twoFactorEnabled=0;
  UPDATE "user" SET credential_revision=credential_revision+1 WHERE id=NEW.id;
  DELETE FROM session WHERE userId=NEW.id;
  DELETE FROM verification WHERE value=NEW.id;
  DELETE FROM app_two_factor_enrollment WHERE user_id=NEW.id;
  DELETE FROM app_two_factor_replay WHERE user_id=NEW.id;
END;
-- statement-breakpoint
CREATE TRIGGER app_two_factor_revision_revoke AFTER UPDATE OF credential_revision ON "user"
WHEN OLD.credential_revision IS NOT NEW.credential_revision
BEGIN
  DELETE FROM app_two_factor_challenge WHERE user_id=NEW.id;
  DELETE FROM app_two_factor_enrollment WHERE user_id=NEW.id;
END;
