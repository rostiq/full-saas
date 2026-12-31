-- Invitation state and membership changes are immutable receipts, not floating privileges.
CREATE TABLE app_team_invite (
  invite_id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES app_tenant(tenant_id) ON DELETE RESTRICT,
  issuer_user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
  issuer_revision INTEGER NOT NULL CHECK(typeof(issuer_revision)='integer' AND issuer_revision>=0),
  target_email TEXT NOT NULL CHECK(length(target_email) BETWEEN 1 AND 320 AND target_email=lower(target_email)),
  target_user_id TEXT REFERENCES "user"(id) ON DELETE RESTRICT,
  expected_revision INTEGER CHECK(expected_revision IS NULL OR (target_user_id IS NOT NULL AND typeof(expected_revision)='integer' AND expected_revision>=0)),
  token_digest TEXT NOT NULL UNIQUE CHECK(length(token_digest)=64 AND token_digest NOT GLOB '*[^0-9a-f]*'),
  created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>0),
  expires_at INTEGER NOT NULL CHECK(typeof(expires_at)='integer' AND expires_at-created_at=86400000),
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','revoked')),
  accepted_user_id TEXT REFERENCES "user"(id) ON DELETE RESTRICT,
  accepted_at INTEGER,
  revoked_at INTEGER,
  CHECK((state='pending' AND accepted_user_id IS NULL AND accepted_at IS NULL AND revoked_at IS NULL)
    OR (state='accepted' AND accepted_user_id IS NOT NULL AND typeof(accepted_at)='integer' AND accepted_at>=created_at AND accepted_at<expires_at AND revoked_at IS NULL)
    OR (state='revoked' AND accepted_user_id IS NULL AND accepted_at IS NULL AND typeof(revoked_at)='integer' AND revoked_at>=created_at))
);
-- statement-breakpoint
CREATE INDEX app_team_invite_scope_idx ON app_team_invite(tenant_id,created_at DESC,invite_id);
-- statement-breakpoint
CREATE TABLE app_team_revocation (
  operation_id TEXT PRIMARY KEY NOT NULL,
  tenant_id TEXT NOT NULL,
  target_user_id TEXT NOT NULL,
  actor_user_id TEXT NOT NULL,
  expected_revision INTEGER NOT NULL CHECK(typeof(expected_revision)='integer' AND expected_revision>=0),
  revoked_at INTEGER NOT NULL CHECK(typeof(revoked_at)='integer' AND revoked_at>0),
  UNIQUE(tenant_id,target_user_id,expected_revision),
  FOREIGN KEY(tenant_id,target_user_id) REFERENCES app_tenant_member(tenant_id,user_id) ON DELETE RESTRICT,
  FOREIGN KEY(tenant_id,actor_user_id) REFERENCES app_tenant_member(tenant_id,user_id) ON DELETE RESTRICT
);
-- statement-breakpoint
CREATE TRIGGER app_team_invite_issue_guard BEFORE INSERT ON app_team_invite
BEGIN
  SELECT CASE WHEN NEW.state<>'pending' OR NOT EXISTS(
    SELECT 1 FROM app_tenant_member m JOIN "user" u ON u.id=m.user_id JOIN app_account_access a ON a.user_id=u.id
    WHERE m.tenant_id=NEW.tenant_id AND m.user_id=NEW.issuer_user_id AND m.role='owner' AND m.state='active'
      AND u.emailVerified=1 AND a.state='active' AND u.credential_revision=NEW.issuer_revision AND u.email<>NEW.target_email)
    OR (NEW.target_user_id IS NULL AND EXISTS(SELECT 1 FROM "user" WHERE email=NEW.target_email))
    OR (NEW.target_user_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM "user" WHERE id=NEW.target_user_id AND email=NEW.target_email))
    OR (NEW.expected_revision IS NULL AND EXISTS(SELECT 1 FROM app_tenant_member WHERE tenant_id=NEW.tenant_id AND user_id=NEW.target_user_id))
    OR (NEW.expected_revision IS NOT NULL AND NOT EXISTS(SELECT 1 FROM app_tenant_member WHERE tenant_id=NEW.tenant_id AND user_id=NEW.target_user_id AND role='member' AND state='revoked' AND revision=NEW.expected_revision))
    OR (SELECT count(*) FROM app_team_invite WHERE tenant_id=NEW.tenant_id)>=50
    OR (SELECT count(*) FROM app_team_invite WHERE tenant_id=NEW.tenant_id AND state='pending' AND expires_at>NEW.created_at)>=10
    OR EXISTS(SELECT 1 FROM app_team_invite WHERE tenant_id=NEW.tenant_id AND target_email=NEW.target_email AND state='pending' AND expires_at>NEW.created_at)
    THEN RAISE(ABORT,'team invitation denied') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_team_invite_terminal_guard BEFORE UPDATE ON app_team_invite
BEGIN
  SELECT CASE WHEN OLD.state<>'pending' OR NEW.state NOT IN ('accepted','revoked')
    OR NEW.invite_id IS NOT OLD.invite_id OR NEW.tenant_id IS NOT OLD.tenant_id OR NEW.issuer_user_id IS NOT OLD.issuer_user_id
    OR NEW.issuer_revision IS NOT OLD.issuer_revision OR NEW.target_email IS NOT OLD.target_email
    OR NEW.target_user_id IS NOT OLD.target_user_id OR NEW.expected_revision IS NOT OLD.expected_revision
    OR NEW.token_digest IS NOT OLD.token_digest OR NEW.created_at IS NOT OLD.created_at OR NEW.expires_at IS NOT OLD.expires_at
    OR NOT EXISTS(SELECT 1 FROM app_tenant_member m JOIN "user" u ON u.id=m.user_id JOIN app_account_access a ON a.user_id=u.id
      WHERE m.tenant_id=OLD.tenant_id AND m.user_id=OLD.issuer_user_id AND m.role='owner' AND m.state='active' AND u.emailVerified=1 AND a.state='active')
    THEN RAISE(ABORT,'team invitation immutable') END;
  SELECT CASE WHEN NEW.state='accepted' AND (
    NOT EXISTS(SELECT 1 FROM "user" u JOIN app_account_access a ON a.user_id=u.id
      WHERE u.id=NEW.accepted_user_id AND u.email=OLD.target_email AND u.emailVerified=1 AND a.state='active'
        AND (OLD.target_user_id IS NULL OR OLD.target_user_id=u.id))
    OR NOT EXISTS(SELECT 1 FROM "user" WHERE id=OLD.issuer_user_id AND credential_revision=OLD.issuer_revision)
    OR (OLD.expected_revision IS NULL AND EXISTS(SELECT 1 FROM app_tenant_member WHERE tenant_id=OLD.tenant_id AND user_id=NEW.accepted_user_id))
    OR (OLD.expected_revision IS NOT NULL AND NOT EXISTS(SELECT 1 FROM app_tenant_member WHERE tenant_id=OLD.tenant_id AND user_id=NEW.accepted_user_id AND role='member' AND state='revoked' AND revision=OLD.expected_revision))
    ) THEN RAISE(ABORT,'team invitation stale') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_team_invite_accept AFTER UPDATE ON app_team_invite WHEN NEW.state='accepted'
BEGIN
  INSERT INTO app_tenant_member(tenant_id,user_id,role,joined_at)
    SELECT NEW.tenant_id,NEW.accepted_user_id,'member',NEW.accepted_at WHERE NEW.expected_revision IS NULL;
  UPDATE app_tenant_member SET state='active',revision=revision+1
    WHERE NEW.expected_revision IS NOT NULL AND tenant_id=NEW.tenant_id AND user_id=NEW.accepted_user_id AND revision=NEW.expected_revision;
END;
-- statement-breakpoint
CREATE TRIGGER app_team_invite_keep BEFORE DELETE ON app_team_invite
BEGIN SELECT RAISE(ABORT,'team invitation retained'); END;
-- statement-breakpoint
CREATE TRIGGER app_team_revocation_guard BEFORE INSERT ON app_team_revocation
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM app_tenant_member m JOIN "user" u ON u.id=m.user_id JOIN app_account_access a ON a.user_id=u.id
      WHERE m.tenant_id=NEW.tenant_id AND m.user_id=NEW.actor_user_id AND m.role='owner' AND m.state='active' AND u.emailVerified=1 AND a.state='active')
    OR NOT EXISTS(SELECT 1 FROM app_tenant_member WHERE tenant_id=NEW.tenant_id AND user_id=NEW.target_user_id
      AND role='member' AND state='active' AND revision=NEW.expected_revision)
    THEN RAISE(ABORT,'team revocation denied') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_team_revocation_apply AFTER INSERT ON app_team_revocation
BEGIN UPDATE app_tenant_member SET state='revoked',revision=revision+1 WHERE tenant_id=NEW.tenant_id AND user_id=NEW.target_user_id AND revision=NEW.expected_revision; END;
-- statement-breakpoint
CREATE TRIGGER app_team_revocation_immutable BEFORE UPDATE ON app_team_revocation
BEGIN SELECT RAISE(ABORT,'team revocation immutable'); END;
-- statement-breakpoint
CREATE TRIGGER app_team_revocation_keep BEFORE DELETE ON app_team_revocation
BEGIN SELECT RAISE(ABORT,'team revocation retained'); END;
-- statement-breakpoint
CREATE TRIGGER app_team_member_grant_gate BEFORE INSERT ON app_tenant_member WHEN NEW.role='member'
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM app_team_invite WHERE tenant_id=NEW.tenant_id AND accepted_user_id=NEW.user_id AND state='accepted' AND expected_revision IS NULL AND accepted_at=NEW.joined_at)
    THEN RAISE(ABORT,'team membership requires invitation') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_team_member_transition_gate BEFORE UPDATE ON app_tenant_member WHEN OLD.role='member'
BEGIN
  SELECT CASE WHEN NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM app_team_revocation WHERE tenant_id=OLD.tenant_id AND target_user_id=OLD.user_id AND expected_revision=OLD.revision)
    OR NEW.state='active' AND NOT EXISTS(SELECT 1 FROM app_team_invite WHERE tenant_id=OLD.tenant_id AND accepted_user_id=OLD.user_id AND state='accepted' AND expected_revision=OLD.revision)
    THEN RAISE(ABORT,'team membership requires receipt') END;
END;
