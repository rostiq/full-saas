-- Additive read-only index across the immutable account access journal.
CREATE INDEX app_access_audit_chronological_idx
  ON app_access_audit(occurred_at DESC,operation_id DESC);
