-- Explicit tenant ownership and scoped data are separate from personal account data.
CREATE TABLE app_tenant (
  tenant_id TEXT PRIMARY KEY NOT NULL,
  owner_user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
  created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>0)
);
-- statement-breakpoint
CREATE INDEX app_tenant_owner_idx ON app_tenant(owner_user_id);
-- statement-breakpoint
CREATE TABLE app_tenant_member (
  tenant_id TEXT NOT NULL REFERENCES app_tenant(tenant_id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
  role TEXT NOT NULL CHECK(role IN ('owner','member')),
  state TEXT NOT NULL DEFAULT 'active' CHECK(state IN ('active','revoked')),
  revision INTEGER NOT NULL DEFAULT 0 CHECK(typeof(revision)='integer' AND revision>=0),
  joined_at INTEGER NOT NULL CHECK(typeof(joined_at)='integer' AND joined_at>0),
  PRIMARY KEY(tenant_id,user_id),
  CHECK(role<>'owner' OR (state='active' AND revision=0))
);
-- statement-breakpoint
CREATE INDEX app_tenant_member_user_idx ON app_tenant_member(user_id,state,tenant_id);
-- statement-breakpoint
CREATE TABLE app_tenant_record (
  record_id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES app_tenant(tenant_id) ON DELETE RESTRICT,
  created_by TEXT NOT NULL,
  text TEXT NOT NULL CHECK(length(text) BETWEEN 1 AND 500),
  created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>0),
  FOREIGN KEY(tenant_id,created_by) REFERENCES app_tenant_member(tenant_id,user_id) ON DELETE RESTRICT
);
-- statement-breakpoint
CREATE INDEX app_tenant_record_scope_idx ON app_tenant_record(tenant_id,created_at DESC,record_id);
-- statement-breakpoint
CREATE TRIGGER app_tenant_create_guard BEFORE INSERT ON app_tenant
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM "user" u JOIN app_account_access a ON a.user_id=u.id
    WHERE u.id=NEW.owner_user_id AND u.emailVerified=1 AND a.state='active')
    OR (SELECT count(*) FROM app_tenant WHERE owner_user_id=NEW.owner_user_id)>=5
    OR (SELECT count(*) FROM app_tenant_member WHERE user_id=NEW.owner_user_id AND state='active')>=20
    THEN RAISE(ABORT,'tenant creation denied') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_tenant_create_owner AFTER INSERT ON app_tenant
BEGIN INSERT INTO app_tenant_member(tenant_id,user_id,role,joined_at)
  VALUES(NEW.tenant_id,NEW.owner_user_id,'owner',NEW.created_at); END;
-- statement-breakpoint
CREATE TRIGGER app_tenant_immutable BEFORE UPDATE ON app_tenant
BEGIN SELECT RAISE(ABORT,'tenant ownership immutable'); END;
-- statement-breakpoint
CREATE TRIGGER app_tenant_keep BEFORE DELETE ON app_tenant
BEGIN SELECT RAISE(ABORT,'tenant retained'); END;
-- statement-breakpoint
CREATE TRIGGER app_tenant_member_insert_guard BEFORE INSERT ON app_tenant_member
BEGIN
  SELECT CASE WHEN NEW.state<>'active' OR NEW.revision<>0 OR NOT EXISTS(
    SELECT 1 FROM app_tenant t JOIN "user" u ON u.id=NEW.user_id JOIN app_account_access a ON a.user_id=u.id
    WHERE t.tenant_id=NEW.tenant_id AND u.emailVerified=1 AND a.state='active' AND
      ((NEW.role='owner' AND t.owner_user_id=NEW.user_id) OR (NEW.role='member' AND t.owner_user_id<>NEW.user_id)))
    OR (SELECT count(*) FROM app_tenant_member WHERE user_id=NEW.user_id AND state='active')>=20
    OR (SELECT count(*) FROM app_tenant_member WHERE tenant_id=NEW.tenant_id AND state='active')>=25
    OR (SELECT count(*) FROM app_tenant_member WHERE tenant_id=NEW.tenant_id)>=50
    THEN RAISE(ABORT,'tenant membership denied') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_tenant_member_update_guard BEFORE UPDATE ON app_tenant_member
BEGIN
  SELECT CASE WHEN OLD.role='owner' OR NEW.tenant_id IS NOT OLD.tenant_id OR NEW.user_id IS NOT OLD.user_id
    OR NEW.role IS NOT OLD.role OR NEW.joined_at IS NOT OLD.joined_at OR NEW.state=OLD.state OR NEW.revision<>OLD.revision+1
    OR (NEW.state='active' AND ((SELECT count(*) FROM app_tenant_member WHERE user_id=NEW.user_id AND state='active')>=20
      OR (SELECT count(*) FROM app_tenant_member WHERE tenant_id=NEW.tenant_id AND state='active')>=25
      OR NOT EXISTS(SELECT 1 FROM "user" u JOIN app_account_access a ON a.user_id=u.id WHERE u.id=NEW.user_id AND u.emailVerified=1 AND a.state='active')))
    THEN RAISE(ABORT,'invalid tenant membership transition') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_tenant_member_keep BEFORE DELETE ON app_tenant_member
BEGIN SELECT RAISE(ABORT,'tenant membership retained'); END;
-- statement-breakpoint
CREATE TRIGGER app_tenant_record_insert_guard BEFORE INSERT ON app_tenant_record
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM app_tenant_member m JOIN "user" u ON u.id=m.user_id
    JOIN app_account_access a ON a.user_id=u.id WHERE m.tenant_id=NEW.tenant_id AND m.user_id=NEW.created_by
    AND m.state='active' AND u.emailVerified=1 AND a.state='active')
    OR (SELECT count(*) FROM app_tenant_record WHERE tenant_id=NEW.tenant_id)>=100
    THEN RAISE(ABORT,'tenant record denied') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_tenant_record_immutable BEFORE UPDATE ON app_tenant_record
BEGIN SELECT RAISE(ABORT,'tenant record immutable'); END;
-- statement-breakpoint
CREATE TRIGGER app_tenant_record_keep BEFORE DELETE ON app_tenant_record
BEGIN SELECT RAISE(ABORT,'tenant record retained'); END;
