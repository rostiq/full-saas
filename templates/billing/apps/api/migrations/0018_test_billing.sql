-- Optional test-mode billing, no card details, raw event payload or checkout URL.
CREATE TABLE app_billing_checkout(
  operation_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user"(id),
  price_id TEXT NOT NULL,
  created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>0),
  expires_at INTEGER NOT NULL CHECK(typeof(expires_at)='integer' AND expires_at>created_at),
  state TEXT NOT NULL CHECK(state IN('reserved','created','bound','expired')),
  provider_session_id TEXT UNIQUE,
  CHECK((state='reserved' AND provider_session_id IS NULL) OR (state<>'reserved' AND provider_session_id IS NOT NULL))
);
-- statement-breakpoint
CREATE UNIQUE INDEX app_billing_one_open_checkout ON app_billing_checkout(user_id) WHERE state IN('reserved','created');
-- statement-breakpoint
CREATE INDEX app_billing_checkout_history ON app_billing_checkout(user_id,created_at);
-- statement-breakpoint
CREATE TABLE app_billing_subscription(
  subscription_id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL UNIQUE REFERENCES app_billing_checkout(operation_id),
  user_id TEXT NOT NULL REFERENCES "user"(id),
  customer_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN('pending','active','inactive','conflict','canceled')),
  valid_until INTEGER NOT NULL CHECK(typeof(valid_until)='integer' AND valid_until>=0),
  last_event_at INTEGER NOT NULL DEFAULT 0 CHECK(typeof(last_event_at)='integer' AND last_event_at>=0),
  last_event_id TEXT,
  CHECK((state='active' AND valid_until>0) OR (state<>'active' AND valid_until=0))
);
-- statement-breakpoint
CREATE UNIQUE INDEX app_billing_one_current_subscription ON app_billing_subscription(user_id) WHERE state<>'canceled';
-- statement-breakpoint
CREATE TABLE app_billing_event(
  event_id TEXT PRIMARY KEY,
  digest TEXT NOT NULL CHECK(length(digest)=64 AND digest NOT GLOB '*[^0-9a-f]*'),
  kind TEXT NOT NULL CHECK(kind IN('bind','expire','subscription')),
  operation_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  provider_session_id TEXT,
  subscription_id TEXT,
  customer_id TEXT,
  price_id TEXT,
  next_state TEXT CHECK(next_state IN('active','inactive','canceled')),
  valid_until INTEGER NOT NULL CHECK(typeof(valid_until)='integer' AND valid_until>=0),
  event_at INTEGER NOT NULL CHECK(typeof(event_at)='integer' AND event_at>0),
  received_at INTEGER NOT NULL CHECK(typeof(received_at)='integer' AND received_at>0),
  CHECK((kind='bind' AND provider_session_id IS NOT NULL AND subscription_id IS NOT NULL AND customer_id IS NOT NULL AND price_id IS NULL AND next_state IS NULL AND valid_until=0)
    OR (kind='expire' AND provider_session_id IS NOT NULL AND subscription_id IS NULL AND customer_id IS NULL AND price_id IS NULL AND next_state IS NULL AND valid_until=0)
    OR (kind='subscription' AND provider_session_id IS NULL AND subscription_id IS NOT NULL AND customer_id IS NOT NULL AND next_state IS NOT NULL
      AND ((next_state='active' AND price_id IS NOT NULL AND valid_until>event_at) OR (next_state<>'active' AND valid_until=0))))
);
-- statement-breakpoint
CREATE TRIGGER app_billing_checkout_initial BEFORE INSERT ON app_billing_checkout
WHEN NEW.state<>'reserved' OR EXISTS(SELECT 1 FROM app_billing_subscription WHERE user_id=NEW.user_id AND state<>'canceled')
BEGIN SELECT RAISE(ABORT,'checkout reservation not allowed'); END;
-- statement-breakpoint
CREATE TRIGGER app_billing_event_guard BEFORE INSERT ON app_billing_event
BEGIN
  SELECT CASE WHEN NEW.kind IN('bind','expire') AND NOT EXISTS(
    SELECT 1 FROM app_billing_checkout c WHERE c.operation_id=NEW.operation_id AND c.user_id=NEW.user_id
      AND c.provider_session_id=NEW.provider_session_id
      AND ((NEW.kind='bind' AND (c.state='created' OR (c.state='bound' AND EXISTS(
        SELECT 1 FROM app_billing_subscription b WHERE b.operation_id=c.operation_id AND b.subscription_id=NEW.subscription_id AND b.customer_id=NEW.customer_id))))
        OR (NEW.kind='expire' AND c.state IN('created','expired')))
  ) THEN RAISE(ABORT,'checkout event not bound') END;
  SELECT CASE WHEN NEW.kind='subscription' AND NOT EXISTS(
    SELECT 1 FROM app_billing_subscription b WHERE b.operation_id=NEW.operation_id AND b.user_id=NEW.user_id
      AND b.subscription_id=NEW.subscription_id AND b.customer_id=NEW.customer_id
  ) THEN RAISE(ABORT,'subscription event not bound') END;
  SELECT CASE WHEN NEW.kind='subscription' AND NEW.next_state='active' AND NOT EXISTS(
    SELECT 1 FROM app_billing_checkout c WHERE c.operation_id=NEW.operation_id AND c.price_id=NEW.price_id
  ) THEN RAISE(ABORT,'subscription price not bound') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_billing_checkout_transition BEFORE UPDATE ON app_billing_checkout
BEGIN
  SELECT CASE WHEN NEW.operation_id IS NOT OLD.operation_id OR NEW.user_id IS NOT OLD.user_id OR NEW.price_id IS NOT OLD.price_id
    OR NEW.created_at IS NOT OLD.created_at OR NEW.expires_at IS NOT OLD.expires_at
    THEN RAISE(ABORT,'checkout binding immutable') END;
  SELECT CASE WHEN NOT ((OLD.state='reserved' AND NEW.state='created' AND OLD.provider_session_id IS NULL AND NEW.provider_session_id IS NOT NULL)
    OR (OLD.state='created' AND NEW.state IN('bound','expired') AND NEW.provider_session_id IS OLD.provider_session_id
      AND EXISTS(SELECT 1 FROM app_billing_event e WHERE e.operation_id=OLD.operation_id AND e.provider_session_id=OLD.provider_session_id
        AND e.kind=CASE WHEN NEW.state='bound' THEN 'bind' ELSE 'expire' END)))
    THEN RAISE(ABORT,'invalid checkout transition') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_billing_subscription_initial BEFORE INSERT ON app_billing_subscription
WHEN NEW.state<>'pending' OR NEW.valid_until<>0 OR NEW.last_event_at<>0 OR NEW.last_event_id IS NOT NULL OR NOT EXISTS(
  SELECT 1 FROM app_billing_event e WHERE e.kind='bind' AND e.operation_id=NEW.operation_id AND e.user_id=NEW.user_id
    AND e.subscription_id=NEW.subscription_id AND e.customer_id=NEW.customer_id)
BEGIN SELECT RAISE(ABORT,'invalid subscription binding'); END;
-- statement-breakpoint
CREATE TRIGGER app_billing_subscription_transition BEFORE UPDATE ON app_billing_subscription
BEGIN
  SELECT CASE WHEN NEW.subscription_id IS NOT OLD.subscription_id OR NEW.operation_id IS NOT OLD.operation_id OR NEW.user_id IS NOT OLD.user_id
    OR NEW.customer_id IS NOT OLD.customer_id OR OLD.state='canceled' OR NEW.last_event_id IS OLD.last_event_id OR NEW.last_event_at<OLD.last_event_at
    OR NOT EXISTS(SELECT 1 FROM app_billing_event e WHERE e.event_id=NEW.last_event_id AND e.kind='subscription' AND e.subscription_id=OLD.subscription_id)
    THEN RAISE(ABORT,'subscription binding immutable') END;
  SELECT CASE WHEN NEW.state='active' AND NOT EXISTS(SELECT 1 FROM app_billing_event e WHERE e.event_id=NEW.last_event_id
    AND e.next_state='active' AND e.valid_until=NEW.valid_until AND e.event_at=NEW.last_event_at)
    THEN RAISE(ABORT,'active entitlement requires verified event') END;
END;
-- statement-breakpoint
CREATE TRIGGER app_billing_bind AFTER INSERT ON app_billing_event WHEN NEW.kind='bind'
BEGIN
  INSERT INTO app_billing_subscription(subscription_id,operation_id,user_id,customer_id,state,valid_until)
    SELECT NEW.subscription_id,NEW.operation_id,NEW.user_id,NEW.customer_id,'pending',0
    WHERE NOT EXISTS(SELECT 1 FROM app_billing_subscription WHERE operation_id=NEW.operation_id);
  UPDATE app_billing_checkout SET state='bound' WHERE operation_id=NEW.operation_id AND state='created';
END;
-- statement-breakpoint
CREATE TRIGGER app_billing_expire AFTER INSERT ON app_billing_event WHEN NEW.kind='expire'
BEGIN UPDATE app_billing_checkout SET state='expired' WHERE operation_id=NEW.operation_id AND state='created'; END;
-- statement-breakpoint
CREATE TRIGGER app_billing_subscription_event AFTER INSERT ON app_billing_event WHEN NEW.kind='subscription'
BEGIN
  UPDATE app_billing_subscription SET
    state=CASE WHEN NEW.next_state='canceled' THEN 'canceled'
      WHEN NEW.event_at=last_event_at AND (state<>NEW.next_state OR valid_until<>NEW.valid_until) THEN 'conflict'
      ELSE NEW.next_state END,
    valid_until=CASE WHEN NEW.next_state='canceled' OR (NEW.event_at=last_event_at AND (state<>NEW.next_state OR valid_until<>NEW.valid_until)) THEN 0 ELSE NEW.valid_until END,
    last_event_at=max(last_event_at,NEW.event_at),last_event_id=NEW.event_id
    WHERE subscription_id=NEW.subscription_id AND state<>'canceled' AND (NEW.event_at>=last_event_at OR NEW.next_state='canceled');
END;
-- statement-breakpoint
CREATE TRIGGER app_billing_event_no_update BEFORE UPDATE ON app_billing_event BEGIN SELECT RAISE(ABORT,'billing event immutable'); END;
-- statement-breakpoint
CREATE TRIGGER app_billing_event_no_delete BEFORE DELETE ON app_billing_event BEGIN SELECT RAISE(ABORT,'billing event immutable'); END;
-- statement-breakpoint
CREATE TRIGGER app_billing_checkout_no_delete BEFORE DELETE ON app_billing_checkout BEGIN SELECT RAISE(ABORT,'checkout history immutable'); END;
-- statement-breakpoint
CREATE TRIGGER app_billing_subscription_no_delete BEFORE DELETE ON app_billing_subscription BEGIN SELECT RAISE(ABORT,'subscription history immutable'); END;
