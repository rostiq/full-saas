-- Only a verified typed integration status and digest are retained, never raw payloads.
CREATE TABLE app_webhook_receipt (
  event_id TEXT PRIMARY KEY NOT NULL CHECK(length(event_id)=36 AND event_id=lower(event_id) AND event_id NOT GLOB '*[^0-9a-f-]*'),
  payload_digest TEXT NOT NULL CHECK(length(payload_digest)=64 AND payload_digest NOT GLOB '*[^0-9a-f]*'),
  event_type TEXT NOT NULL CHECK(event_type='integration.status'),
  status TEXT NOT NULL CHECK(status IN ('healthy','degraded','down')),
  received_at INTEGER NOT NULL CHECK(typeof(received_at)='integer' AND received_at>0)
);
-- statement-breakpoint
CREATE INDEX app_webhook_receipt_recent ON app_webhook_receipt(received_at DESC,event_id);
-- statement-breakpoint
CREATE TRIGGER app_webhook_receipt_immutable BEFORE UPDATE ON app_webhook_receipt
BEGIN SELECT RAISE(ABORT,'immutable webhook receipt'); END;
-- statement-breakpoint
CREATE TRIGGER app_webhook_receipt_keep BEFORE DELETE ON app_webhook_receipt
BEGIN SELECT RAISE(ABORT,'webhook history retained'); END;
-- statement-breakpoint
CREATE TRIGGER app_webhook_receipt_cap BEFORE INSERT ON app_webhook_receipt
WHEN (SELECT count(*) FROM app_webhook_receipt)>=1000
BEGIN SELECT RAISE(ABORT,'webhook receipt capacity'); END;
