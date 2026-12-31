-- Optional explicit approval policy. Existing access rows are preserved.
DROP TRIGGER app_account_access_new_user;
-- statement-breakpoint
CREATE TRIGGER app_account_access_new_user AFTER INSERT ON "user"
BEGIN INSERT INTO app_account_access(user_id,state) VALUES(NEW.id,'suspended'); END;
-- statement-breakpoint
DROP TRIGGER app_account_access_guard;
-- statement-breakpoint
CREATE TRIGGER app_account_access_guard BEFORE UPDATE ON app_account_access
BEGIN
  SELECT CASE WHEN NEW.user_id IS NOT OLD.user_id OR NEW.revision<>OLD.revision+1
    OR (NEW.state=OLD.state AND NEW.role=OLD.role)
    OR NEW.last_operation_id IS NULL OR NEW.last_operation_id IS OLD.last_operation_id
    OR NEW.last_actor_user_id IS NULL
  THEN RAISE(ABORT,'invalid access transition') END;
  SELECT CASE WHEN NEW.last_actor_user_id=OLD.user_id AND NOT (
    OLD.revision=0 AND OLD.role='member' AND OLD.state IN ('active','suspended') AND NEW.role='admin' AND NEW.state='active'
    AND NEW.last_operation_id='bootstrap:'||OLD.user_id
    AND EXISTS(SELECT 1 FROM app_first_administrator WHERE user_id=OLD.user_id)
  ) THEN RAISE(ABORT,'self access transition forbidden') END;
  SELECT CASE WHEN NEW.last_actor_user_id<>OLD.user_id AND NOT EXISTS (
    SELECT 1 FROM app_account_access a JOIN "user" u ON u.id=a.user_id
    WHERE a.user_id=NEW.last_actor_user_id AND a.role='admin' AND a.state='active' AND u.emailVerified=1
  ) THEN RAISE(ABORT,'administrator authority required') END;
  SELECT CASE WHEN OLD.state='suspended' AND NEW.state='active' AND NOT EXISTS(
    SELECT 1 FROM "user" WHERE id=OLD.user_id AND emailVerified=1
  ) THEN RAISE(ABORT,'verified approval required') END;
  SELECT CASE WHEN NEW.role='admin' AND NEW.state='active' AND NOT EXISTS(
    SELECT 1 FROM "user" WHERE id=OLD.user_id AND emailVerified=1
  ) THEN RAISE(ABORT,'verified administrator required') END;
  SELECT CASE WHEN OLD.role='admin' AND OLD.state='active'
    AND (NEW.role<>'admin' OR NEW.state<>'active') AND NOT EXISTS(
      SELECT 1 FROM app_account_access a JOIN "user" u ON u.id=a.user_id
      WHERE a.user_id<>OLD.user_id AND a.role='admin' AND a.state='active' AND u.emailVerified=1
    ) THEN RAISE(ABORT,'last active administrator') END;
END;
-- statement-breakpoint
DROP TRIGGER app_account_access_first_admin;
-- statement-breakpoint
CREATE TRIGGER app_account_access_first_admin AFTER INSERT ON app_first_administrator
BEGIN
  UPDATE app_account_access SET role='admin',state='active',revision=revision+1,
    last_operation_id='bootstrap:'||NEW.user_id,last_actor_user_id=NEW.user_id
    WHERE user_id=NEW.user_id AND role='member' AND state IN ('active','suspended') AND revision=0;
  SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'initial administrator transition failed') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_account_approval_session_guard BEFORE INSERT ON session
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM "user" u JOIN app_account_access a ON a.user_id=u.id
    WHERE u.id=NEW.userId AND u.emailVerified=1 AND a.state='active')
    THEN RAISE(ABORT,'account approval required') END;
END;
