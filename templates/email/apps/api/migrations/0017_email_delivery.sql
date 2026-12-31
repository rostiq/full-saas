-- Local operator delivery receipts. No recipient, message body, auth URL or key
-- is copied into this ledger. The local auth outbox remains the source of truth.
CREATE TABLE app_email_delivery(
  mail_id TEXT PRIMARY KEY,
  payload_digest TEXT NOT NULL CHECK(length(payload_digest)=64 AND payload_digest NOT GLOB '*[^0-9a-f]*'),
  operation_id TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL CHECK(state IN('claimed','accepted','retryable','rejected')),
  attempts INTEGER NOT NULL CHECK(typeof(attempts)='integer' AND attempts BETWEEN 1 AND 3),
  created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>0),
  updated_at INTEGER NOT NULL CHECK(typeof(updated_at)='integer' AND updated_at>=created_at),
  lease_until INTEGER NOT NULL CHECK(typeof(lease_until)='integer' AND lease_until>=updated_at),
  provider_id TEXT CHECK(provider_id IS NULL OR (length(provider_id) BETWEEN 1 AND 128)),
  CHECK((state='accepted' AND provider_id IS NOT NULL) OR (state<>'accepted' AND provider_id IS NULL))
);
-- statement-breakpoint
CREATE INDEX app_email_delivery_quota ON app_email_delivery(updated_at);
-- statement-breakpoint
CREATE TRIGGER app_email_delivery_initial BEFORE INSERT ON app_email_delivery
WHEN NEW.state<>'claimed' OR NEW.attempts<>1 OR NEW.updated_at<>NEW.created_at OR NEW.lease_until<=NEW.updated_at
BEGIN SELECT RAISE(ABORT,'invalid mail delivery claim'); END;
-- statement-breakpoint
CREATE TRIGGER app_email_delivery_transition BEFORE UPDATE ON app_email_delivery
BEGIN
  SELECT CASE WHEN NEW.mail_id IS NOT OLD.mail_id OR NEW.payload_digest IS NOT OLD.payload_digest OR NEW.created_at IS NOT OLD.created_at
    OR OLD.state IN('accepted','rejected') OR NEW.updated_at<OLD.updated_at
    THEN RAISE(ABORT,'mail delivery receipt immutable') END;
  SELECT CASE WHEN NEW.state='claimed' AND (
    NEW.attempts<>OLD.attempts+1 OR NEW.operation_id IS OLD.operation_id OR NEW.updated_at<OLD.lease_until OR NEW.lease_until<=NEW.updated_at
  ) THEN RAISE(ABORT,'invalid mail delivery retry') END;
  SELECT CASE WHEN NEW.state<>'claimed' AND (
    OLD.state<>'claimed' OR NEW.attempts<>OLD.attempts OR NEW.operation_id IS NOT OLD.operation_id
  ) THEN RAISE(ABORT,'invalid mail delivery completion') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_email_delivery_no_delete BEFORE DELETE ON app_email_delivery
BEGIN SELECT RAISE(ABORT,'mail delivery receipt immutable'); END;
-- statement-breakpoint
CREATE TRIGGER app_email_outbox_immutable BEFORE UPDATE OF recipient,purpose,url,created_at,expires_at ON auth_local_mail
BEGIN SELECT RAISE(ABORT,'local mail payload immutable'); END;
