-- The app owns authorization independently of the credential provider.
CREATE TABLE app_account_access (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin')),
  state TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active','suspended')),
  revision INTEGER NOT NULL DEFAULT 0 CHECK (typeof(revision)='integer' AND revision BETWEEN 0 AND 9007199254740991),
  last_operation_id TEXT UNIQUE,
  last_actor_user_id TEXT REFERENCES "user"(id) ON DELETE RESTRICT,
  CHECK ((last_operation_id IS NULL)=(last_actor_user_id IS NULL))
);
-- statement-breakpoint
CREATE TABLE app_access_audit (
  operation_id TEXT PRIMARY KEY NOT NULL,
  actor_user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
  target_user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
  previous_role TEXT NOT NULL CHECK(previous_role IN ('member','admin')),
  next_role TEXT NOT NULL CHECK(next_role IN ('member','admin')),
  previous_state TEXT NOT NULL CHECK(previous_state IN ('active','suspended')),
  next_state TEXT NOT NULL CHECK(next_state IN ('active','suspended')),
  previous_revision INTEGER NOT NULL,
  next_revision INTEGER NOT NULL CHECK(next_revision=previous_revision+1),
  occurred_at INTEGER NOT NULL CHECK(typeof(occurred_at)='integer' AND occurred_at>0)
);
-- statement-breakpoint
-- Existing explicit bootstrap receipt is the sole source of migrated admin authority.
INSERT INTO app_account_access(user_id,role)
SELECT u.id,CASE WHEN g.user_id IS NULL THEN 'member' ELSE 'admin' END
FROM "user" u LEFT JOIN app_first_administrator g ON u.id=g.user_id;
-- statement-breakpoint
CREATE INDEX app_account_access_role_state_idx ON app_account_access(role,state,user_id);
-- statement-breakpoint
CREATE TRIGGER app_account_access_new_user AFTER INSERT ON "user"
BEGIN INSERT INTO app_account_access(user_id) VALUES(NEW.id); END;
-- statement-breakpoint
CREATE TRIGGER app_account_access_keep BEFORE DELETE ON app_account_access
BEGIN SELECT RAISE(ABORT,'access record retained'); END;
-- statement-breakpoint
CREATE TRIGGER app_access_audit_keep BEFORE DELETE ON app_access_audit
BEGIN SELECT RAISE(ABORT,'access audit retained'); END;
-- statement-breakpoint
CREATE TRIGGER app_access_audit_immutable BEFORE UPDATE ON app_access_audit
BEGIN SELECT RAISE(ABORT,'access audit immutable'); END;
-- statement-breakpoint
CREATE TRIGGER app_account_access_guard BEFORE UPDATE ON app_account_access
BEGIN
  SELECT CASE WHEN NEW.user_id IS NOT OLD.user_id OR NEW.revision<>OLD.revision+1
    OR (NEW.state=OLD.state AND NEW.role=OLD.role)
    OR NEW.last_operation_id IS NULL OR NEW.last_operation_id IS OLD.last_operation_id
    OR NEW.last_actor_user_id IS NULL
  THEN RAISE(ABORT,'invalid access transition') END;
  SELECT CASE WHEN NEW.last_actor_user_id=OLD.user_id AND NOT (
    OLD.revision=0 AND OLD.role='member' AND OLD.state='active' AND NEW.role='admin' AND NEW.state='active'
    AND NEW.last_operation_id='bootstrap:'||OLD.user_id
    AND EXISTS(SELECT 1 FROM app_first_administrator WHERE user_id=OLD.user_id)
  ) THEN RAISE(ABORT,'self access transition forbidden') END;
  SELECT CASE WHEN NEW.last_actor_user_id<>OLD.user_id AND NOT EXISTS (
    SELECT 1 FROM app_account_access a JOIN "user" u ON u.id=a.user_id
    WHERE a.user_id=NEW.last_actor_user_id AND a.role='admin' AND a.state='active' AND u.emailVerified=1
  ) THEN RAISE(ABORT,'administrator authority required') END;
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
CREATE TRIGGER app_account_access_audit AFTER UPDATE ON app_account_access
BEGIN
  INSERT INTO app_access_audit(operation_id,actor_user_id,target_user_id,previous_role,next_role,
    previous_state,next_state,previous_revision,next_revision,occurred_at)
  VALUES(NEW.last_operation_id,NEW.last_actor_user_id,NEW.user_id,OLD.role,NEW.role,
    OLD.state,NEW.state,OLD.revision,NEW.revision,CAST(unixepoch('subsec')*1000 AS INTEGER));
  UPDATE "user" SET credential_revision=credential_revision+1
    WHERE id=NEW.user_id AND OLD.state='active' AND NEW.state='suspended';
  DELETE FROM session WHERE userId=NEW.user_id AND OLD.state='active' AND NEW.state='suspended';
END;
-- statement-breakpoint
CREATE TRIGGER app_account_access_first_admin AFTER INSERT ON app_first_administrator
BEGIN
  UPDATE app_account_access SET role='admin',revision=revision+1,
    last_operation_id='bootstrap:'||NEW.user_id,last_actor_user_id=NEW.user_id
    WHERE user_id=NEW.user_id AND role='member' AND state='active' AND revision=0;
  SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'initial administrator transition failed') END;
END;
