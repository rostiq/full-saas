-- Provider identity is isolated, and no Google access/refresh/ID token is persisted.
ALTER TABLE session ADD COLUMN google_subject TEXT;
-- statement-breakpoint
ALTER TABLE session ADD COLUMN google_revision INTEGER;
-- statement-breakpoint
ALTER TABLE session ADD COLUMN google_email TEXT;
-- statement-breakpoint
CREATE TRIGGER google_account_insert_guard BEFORE INSERT ON account
WHEN NEW.providerId='google'
BEGIN
  SELECT CASE WHEN NEW.accessToken IS NOT NULL OR NEW.refreshToken IS NOT NULL OR NEW.idToken IS NOT NULL
    OR NEW.accessTokenExpiresAt IS NOT NULL OR NEW.refreshTokenExpiresAt IS NOT NULL OR NEW.password IS NOT NULL
    OR EXISTS(SELECT 1 FROM account WHERE userId=NEW.userId)
    OR NOT EXISTS(SELECT 1 FROM "user" WHERE id=NEW.userId AND emailVerified=1)
    THEN RAISE(ABORT,'invalid Google account binding') END;
END;
-- statement-breakpoint
CREATE TRIGGER google_account_no_link BEFORE INSERT ON account
WHEN NEW.providerId<>'google' AND EXISTS(SELECT 1 FROM account WHERE userId=NEW.userId AND providerId='google')
BEGIN SELECT RAISE(ABORT,'Google account cannot link credentials'); END;
-- statement-breakpoint
CREATE TRIGGER google_account_immutable BEFORE UPDATE ON account
WHEN OLD.providerId='google' OR NEW.providerId='google'
  OR EXISTS(SELECT 1 FROM account WHERE userId=NEW.userId AND providerId='google')
BEGIN SELECT RAISE(ABORT,'Google identity binding immutable'); END;
-- statement-breakpoint
CREATE TRIGGER google_account_keep BEFORE DELETE ON account
WHEN OLD.providerId='google'
BEGIN SELECT RAISE(ABORT,'Google identity binding retained'); END;
-- statement-breakpoint
CREATE TRIGGER google_session_insert_guard BEFORE INSERT ON session
WHEN NEW.google_subject IS NOT NULL OR NEW.google_revision IS NOT NULL OR NEW.google_email IS NOT NULL
  OR EXISTS(SELECT 1 FROM account WHERE userId=NEW.userId AND providerId='google')
BEGIN
  SELECT CASE WHEN NEW.google_subject IS NULL OR typeof(NEW.google_revision)<>'integer' OR NEW.google_email IS NULL OR
    NOT EXISTS(SELECT 1 FROM "user" u JOIN account p ON p.userId=u.id
      JOIN app_account_access a ON a.user_id=u.id
      WHERE u.id=NEW.userId AND u.email=NEW.google_email AND u.emailVerified=1
      AND u.credential_revision=NEW.google_revision AND a.state='active'
      AND p.providerId='google' AND p.accountId=NEW.google_subject)
    THEN RAISE(ABORT,'invalid Google session fence') END;
END;
-- statement-breakpoint
CREATE TRIGGER google_session_binding_immutable BEFORE UPDATE ON session
WHEN NEW.google_subject IS NOT OLD.google_subject OR NEW.google_revision IS NOT OLD.google_revision
  OR NEW.google_email IS NOT OLD.google_email OR (OLD.google_subject IS NOT NULL AND NEW.userId IS NOT OLD.userId)
BEGIN SELECT RAISE(ABORT,'Google session binding immutable'); END;
