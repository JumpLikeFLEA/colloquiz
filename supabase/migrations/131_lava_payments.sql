-- ============================================================
-- 131_lava_payments.sql
--
-- PAY-004 (docs/decisions/0315, 0293): the payments schema for in-app
-- checkout through lava.top. Three tables and five service-role functions;
-- course_entitlements stays the only thing access reads (_lesson_access_at,
-- 125, requires revoked_at IS NULL; its source CHECK already allows
-- 'purchase', 041).
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time
-- and again before commit:
--   latest migration before this one        -> 130_writing_checks_editor_read.sql
--   latest body of the account-delete RPC   -> 129_writing_checks.sql
-- Re-emitted bodies, each from its latest definition:
--   delete_my_account        129 (orders anonymised, event payloads redacted, section 6)
-- REQUIRES 041 (courses, course_entitlements), 058 (course_entitlements.revoked_at),
-- 119 (profiles), 129.
--
-- ── 1. course_offers ────────────────────────────────────────────────────
-- A course's price in one currency, and lava's offer id for it. At most one
-- active row per course and currency (partial unique index). EUR and USD
-- only (0293 Decision 2: no roubles); RUB is a CHECK change in its own
-- migration. Anyone reads the active rows (the course page shows the price);
-- an admin writes them by SQL until a Studio page exists.
--
-- ── 2. payment_orders ───────────────────────────────────────────────────
-- One checkout. Amount and currency are copied from the offer when the order
-- is made and never change (trigger, section 4), so a later price change
-- cannot make a paid order look wrong. Amounts are integers in minor units
-- (cents); converting lava's decimals is the webhook parser's job (PAY-005).
-- The buyer reads their own rows; nobody in the app writes them.
-- user_id and receipt_email are the only columns delete_my_account clears.
-- At most one 'pending' order per user and course (owner, 2026-12-14): a
-- second checkout is refused while one is open at lava.
--
-- Status: created -> pending (invoice attached) -> paid, or failed /
-- cancelled; failed / cancelled -> paid (lava may still take the money on an
-- invoice we closed: the money decides); paid -> refunded,
-- partially_refunded or charged_back; partially_refunded -> refunded,
-- partially_refunded or charged_back. Checked by a trigger, so even a
-- service-role UPDATE outside the functions cannot skip a step.
--
-- Refund and chargeback (D5, owner 2026-12-14): a full refund and a
-- chargeback both revoke the entitlement this order created (revoked_at;
-- the row is kept); a partial refund keeps access. lava's
-- chargeback.initiated fires when the dispute STARTS, so access closes then,
-- not when the bank decides; a chargeback the seller wins is restored by
-- hand. A reversal that arrives before its payment (lava does not keep
-- order) is held in the held_reversal_* columns and applied by
-- record_lava_payment in the same transaction as the payment.
--
-- ── 3. payment_events ───────────────────────────────────────────────────
-- One row per webhook delivery, written by the route (PAY-005) with the
-- service role. dedupe_key is unique: a duplicate delivery is a conflict,
-- not a second row. No grants to any app role: payloads carry the buyer's
-- email.
--
-- ── 5. Functions (SECURITY DEFINER, EXECUTE for service_role only) ──────
-- create_payment_order, attach_lava_invoice, record_lava_payment,
-- record_lava_reversal, close_payment_order. Each returns
-- {ok:true, ...} or {ok:false, error}. Errors: user_not_found,
-- course_not_found, invalid_email, invalid_currency, no_offer, has_access,
-- order_pending, order_not_found, invalid_invoice, invoice_taken,
-- bad_status, amount_mismatch, invalid_kind, invalid_amount, unknown_order.
--
-- ── 6. Deletion ─────────────────────────────────────────────────────────
-- delete_my_account nulls payment_orders.user_id and receipt_email and keeps
-- amount, currency, status and dates (bookkeeping), and replaces the payload
-- of every delivery tied to those orders with a redaction marker (the
-- payload carries the buyer's email). The entitlement itself is already
-- deleted there (041 onward).
--
-- Not destructive: three new tables, five new functions, one re-emitted
-- function. No DROP TABLE/COLUMN, no TRUNCATE, no UPDATE or DELETE of an
-- existing row at migration time.
-- Safe to re-apply: IF NOT EXISTS, CREATE OR REPLACE, DROP ... IF EXISTS on
-- policies and triggers before creating them.
-- ============================================================
BEGIN;

-- == 1. course_offers =======================================================
CREATE TABLE IF NOT EXISTS course_offers (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id     UUID        NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  provider      TEXT        NOT NULL DEFAULT 'lava' CHECK (provider = 'lava'),
  lava_offer_id TEXT        NOT NULL CHECK (length(btrim(lava_offer_id)) > 0),
  currency      TEXT        NOT NULL CHECK (currency IN ('EUR', 'USD')),
  amount_minor  INTEGER     NOT NULL CHECK (amount_minor > 0),
  active        BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS course_offers_one_active
  ON course_offers (course_id, currency) WHERE active;

ALTER TABLE course_offers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE course_offers FROM anon, authenticated;
GRANT SELECT ON TABLE course_offers TO anon, authenticated;

DROP POLICY IF EXISTS "course_offers: read active" ON course_offers;
CREATE POLICY "course_offers: read active"
  ON course_offers FOR SELECT
  USING (active);


-- == 2. payment_orders ======================================================
CREATE TABLE IF NOT EXISTS payment_orders (
  id                         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                    UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  course_id                  UUID        NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  offer_id                   UUID        NOT NULL REFERENCES course_offers(id) ON DELETE RESTRICT,
  currency                   TEXT        NOT NULL CHECK (currency IN ('EUR', 'USD')),
  amount_minor               INTEGER     NOT NULL CHECK (amount_minor > 0),
  receipt_email              TEXT,
  lava_invoice_id            TEXT        UNIQUE,
  lava_contract_id           TEXT        UNIQUE,
  status                     TEXT        NOT NULL DEFAULT 'created'
    CHECK (status IN ('created', 'pending', 'paid', 'failed', 'cancelled',
                      'refunded', 'partially_refunded', 'charged_back')),
  reversed_minor             INTEGER     NOT NULL DEFAULT 0 CHECK (reversed_minor >= 0),
  held_reversal_kind         TEXT        CHECK (held_reversal_kind IN ('refund_full', 'refund_partial', 'chargeback')),
  held_reversal_amount_minor INTEGER     CHECK (held_reversal_amount_minor >= 0),
  held_reversal_at           TIMESTAMPTZ,
  created_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                 TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at                    TIMESTAMPTZ,
  reversed_at                TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_orders_one_pending
  ON payment_orders (user_id, course_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS payment_orders_user ON payment_orders (user_id);
CREATE INDEX IF NOT EXISTS payment_orders_course ON payment_orders (course_id);

ALTER TABLE payment_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE payment_orders FROM anon, authenticated;
GRANT SELECT ON TABLE payment_orders TO authenticated;

DROP POLICY IF EXISTS "payment_orders: buyer read" ON payment_orders;
CREATE POLICY "payment_orders: buyer read"
  ON payment_orders FOR SELECT
  USING (user_id = (SELECT auth.uid()));


-- == 3. payment_events ======================================================
CREATE TABLE IF NOT EXISTS payment_events (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key   TEXT        NOT NULL UNIQUE CHECK (length(dedupe_key) > 0),
  event_type   TEXT        NOT NULL,
  order_id     UUID        REFERENCES payment_orders(id) ON DELETE SET NULL,
  payload      JSONB       NOT NULL,
  outcome      TEXT,
  received_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  processed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS payment_events_order ON payment_events (order_id);

ALTER TABLE payment_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE payment_events FROM anon, authenticated;


-- == 4. Order guard: status transitions and frozen columns ==================
CREATE OR REPLACE FUNCTION _payment_orders_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.course_id    IS DISTINCT FROM OLD.course_id
  OR NEW.offer_id     IS DISTINCT FROM OLD.offer_id
  OR NEW.currency     IS DISTINCT FROM OLD.currency
  OR NEW.amount_minor IS DISTINCT FROM OLD.amount_minor
  OR NEW.created_at   IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'payment_order_frozen' USING ERRCODE = 'check_violation';
  END IF;
  -- The buyer may only go (account deletion), never change.
  IF NEW.user_id IS DISTINCT FROM OLD.user_id AND NEW.user_id IS NOT NULL THEN
    RAISE EXCEPTION 'payment_order_frozen' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.lava_invoice_id IS DISTINCT FROM OLD.lava_invoice_id AND OLD.lava_invoice_id IS NOT NULL THEN
    RAISE EXCEPTION 'payment_order_frozen' USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
       (OLD.status = 'created'            AND NEW.status IN ('pending', 'failed', 'cancelled'))
    OR (OLD.status = 'pending'            AND NEW.status IN ('paid', 'failed', 'cancelled'))
    OR (OLD.status IN ('failed', 'cancelled') AND NEW.status = 'paid')
    OR (OLD.status = 'paid'               AND NEW.status IN ('refunded', 'partially_refunded', 'charged_back'))
    OR (OLD.status = 'partially_refunded' AND NEW.status IN ('refunded', 'charged_back'))
  ) THEN
    RAISE EXCEPTION 'payment_order_transition % -> %', OLD.status, NEW.status
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS payment_orders_guard ON payment_orders;
CREATE TRIGGER payment_orders_guard
  BEFORE UPDATE ON payment_orders
  FOR EACH ROW EXECUTE FUNCTION _payment_orders_guard();


-- == 5. Functions ===========================================================

-- A new order for one course in one currency, at the offer's price.
-- A 'created' order of the same user and course never reached lava (no
-- invoice), so it is cancelled rather than left to block. A 'pending' one
-- is open at lava: refused, with its id, so the caller can send the buyer
-- back to it. A free-access pass (125) is not an entitlement: its holder
-- may buy.
CREATE OR REPLACE FUNCTION create_payment_order(p_user UUID, p_course UUID, p_currency TEXT, p_email TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email   TEXT := lower(btrim(COALESCE(p_email, '')));
  v_offer   course_offers%ROWTYPE;
  v_pending UUID;
  v_order   UUID;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_user AND deleted_at IS NULL) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'user_not_found');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM courses WHERE id = p_course AND status = 'published') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'course_not_found');
  END IF;
  IF p_currency IS NULL OR p_currency NOT IN ('EUR', 'USD') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_currency');
  END IF;
  IF length(v_email) NOT BETWEEN 3 AND 320 OR v_email !~ '^[^@\s]+@[^@\s]+$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_email');
  END IF;

  -- One checkout at a time per user and course.
  PERFORM pg_advisory_xact_lock(hashtextextended('payment_order:' || p_user::text || ':' || p_course::text, 0));

  SELECT * INTO v_offer FROM course_offers
   WHERE course_id = p_course AND currency = p_currency AND active;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'no_offer');
  END IF;

  IF EXISTS (SELECT 1 FROM course_entitlements
              WHERE user_id = p_user AND course_id = p_course AND revoked_at IS NULL) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'has_access');
  END IF;

  SELECT id INTO v_pending FROM payment_orders
   WHERE user_id = p_user AND course_id = p_course AND status = 'pending';
  IF FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'order_pending', 'order_id', v_pending);
  END IF;

  UPDATE payment_orders SET status = 'cancelled'
   WHERE user_id = p_user AND course_id = p_course AND status = 'created';

  INSERT INTO payment_orders (user_id, course_id, offer_id, currency, amount_minor, receipt_email)
  VALUES (p_user, p_course, v_offer.id, v_offer.currency, v_offer.amount_minor, v_email)
  RETURNING id INTO v_order;

  RETURN jsonb_build_object('ok', true, 'order_id', v_order, 'offer_id', v_offer.id,
                            'lava_offer_id', v_offer.lava_offer_id,
                            'currency', v_offer.currency, 'amount_minor', v_offer.amount_minor);
END;
$$;

-- lava's invoice id, stored before the buyer leaves the app: created -> pending.
CREATE OR REPLACE FUNCTION attach_lava_invoice(p_order UUID, p_invoice_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row payment_orders%ROWTYPE;
  v_inv TEXT := btrim(COALESCE(p_invoice_id, ''));
BEGIN
  IF v_inv = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_invoice');
  END IF;
  SELECT * INTO v_row FROM payment_orders WHERE id = p_order FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'order_not_found');
  END IF;
  IF v_row.status = 'pending' AND v_row.lava_invoice_id = v_inv THEN
    RETURN jsonb_build_object('ok', true, 'already', true);
  END IF;
  IF v_row.status <> 'created' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'bad_status', 'status', v_row.status);
  END IF;
  IF EXISTS (SELECT 1 FROM payment_orders WHERE lava_invoice_id = v_inv) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invoice_taken');
  END IF;
  -- A pending order for the same user and course may have appeared since
  -- this one was made only if create_payment_order was bypassed; the
  -- partial unique index refuses it with 23505.
  BEGIN
    UPDATE payment_orders SET lava_invoice_id = v_inv, status = 'pending' WHERE id = p_order;
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'error', 'order_pending');
  END;
  RETURN jsonb_build_object('ok', true);
END;
$$;

-- Applies a reversal to an order already paid (or partially refunded); the
-- caller holds the order row locked. Revokes only the entitlement this order
-- created: source 'purchase' and source_ref = the order id.
CREATE OR REPLACE FUNCTION _apply_lava_reversal(p_order UUID, p_kind TEXT, p_amount_minor INTEGER)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row    payment_orders%ROWTYPE;
  v_status TEXT := CASE p_kind WHEN 'refund_full' THEN 'refunded'
                               WHEN 'refund_partial' THEN 'partially_refunded'
                               ELSE 'charged_back' END;
BEGIN
  SELECT * INTO v_row FROM payment_orders WHERE id = p_order;
  IF v_row.status IN ('refunded', 'charged_back') THEN
    RETURN v_row.status;  -- already ended; nothing more to do
  END IF;
  IF v_row.status = 'partially_refunded' AND p_kind = 'refund_partial' THEN
    UPDATE payment_orders
       SET reversed_minor = reversed_minor + COALESCE(p_amount_minor, 0), reversed_at = now()
     WHERE id = p_order;
    RETURN 'partially_refunded';
  END IF;

  UPDATE payment_orders
     SET status = v_status,
         reversed_minor = reversed_minor + COALESCE(p_amount_minor, 0),
         reversed_at = now()
   WHERE id = p_order;

  IF p_kind IN ('refund_full', 'chargeback') THEN
    UPDATE course_entitlements
       SET revoked_at = now()
     WHERE user_id = v_row.user_id
       AND course_id = v_row.course_id
       AND source = 'purchase'
       AND source_ref = p_order::text
       AND revoked_at IS NULL;
  END IF;
  RETURN v_status;
END;
$$;

-- A payment lava has confirmed (the route reads the invoice back first,
-- PAY-005). Amount and currency must match the order, or nothing changes.
-- Opens the course: a course_entitlements row with source 'purchase' and
-- source_ref = the order id. An existing grant row (a teacher's or an
-- admin's) becomes the purchase, so a teacher's "Close access" (087 revokes
-- only 'teacher:%' grants) cannot take away what was bought. A second call
-- for the same invoice changes nothing; neither does a payment for an order
-- already reversed. A held reversal is applied here, after the payment.
CREATE OR REPLACE FUNCTION record_lava_payment(p_invoice_id TEXT, p_contract_id TEXT, p_amount_minor INTEGER, p_currency TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row  payment_orders%ROWTYPE;
  v_held TEXT;
BEGIN
  SELECT * INTO v_row FROM payment_orders WHERE lava_invoice_id = btrim(COALESCE(p_invoice_id, '')) FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'order_not_found');
  END IF;
  IF v_row.status IN ('paid', 'refunded', 'partially_refunded', 'charged_back') THEN
    RETURN jsonb_build_object('ok', true, 'already', true, 'order_id', v_row.id, 'status', v_row.status);
  END IF;
  IF v_row.status NOT IN ('pending', 'failed', 'cancelled') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'bad_status', 'status', v_row.status);
  END IF;
  IF p_amount_minor IS DISTINCT FROM v_row.amount_minor OR p_currency IS DISTINCT FROM v_row.currency THEN
    RETURN jsonb_build_object('ok', false, 'error', 'amount_mismatch', 'order_id', v_row.id);
  END IF;

  UPDATE payment_orders
     SET status = 'paid', paid_at = now(),
         lava_contract_id = COALESCE(NULLIF(btrim(p_contract_id), ''), lava_contract_id)
   WHERE id = v_row.id;

  IF v_row.user_id IS NOT NULL THEN
    INSERT INTO course_entitlements (user_id, course_id, source, source_ref)
    VALUES (v_row.user_id, v_row.course_id, 'purchase', v_row.id::text)
    ON CONFLICT (user_id, course_id) DO UPDATE
       SET source = 'purchase', source_ref = EXCLUDED.source_ref,
           revoked_at = NULL, granted_at = now();
  END IF;

  IF v_row.held_reversal_kind IS NOT NULL THEN
    v_held := _apply_lava_reversal(v_row.id, v_row.held_reversal_kind, v_row.held_reversal_amount_minor);
    UPDATE payment_orders
       SET held_reversal_kind = NULL, held_reversal_amount_minor = NULL, held_reversal_at = NULL
     WHERE id = v_row.id;
    RETURN jsonb_build_object('ok', true, 'order_id', v_row.id, 'status', v_held, 'held_applied', true);
  END IF;
  RETURN jsonb_build_object('ok', true, 'order_id', v_row.id, 'status', 'paid');
END;
$$;

-- A refund or a chargeback. p_ref is lava's data.parent_invoice_id, matched
-- against lava_invoice_id, then against lava_contract_id (owner,
-- 2026-12-14). On an order not yet paid it is held, and record_lava_payment
-- applies it when the payment lands.
CREATE OR REPLACE FUNCTION record_lava_reversal(p_ref TEXT, p_kind TEXT, p_amount_minor INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ref TEXT := btrim(COALESCE(p_ref, ''));
  v_row payment_orders%ROWTYPE;
  v_st  TEXT;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('refund_full', 'refund_partial', 'chargeback') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_kind');
  END IF;
  IF p_amount_minor < 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_amount');
  END IF;
  IF v_ref = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unknown_order');
  END IF;

  SELECT * INTO v_row FROM payment_orders WHERE lava_invoice_id = v_ref FOR UPDATE;
  IF NOT FOUND THEN
    SELECT * INTO v_row FROM payment_orders WHERE lava_contract_id = v_ref FOR UPDATE;
  END IF;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unknown_order');
  END IF;

  IF v_row.status IN ('created', 'pending', 'failed', 'cancelled') THEN
    IF v_row.held_reversal_kind IS NOT NULL THEN
      RETURN jsonb_build_object('ok', true, 'already', true, 'order_id', v_row.id, 'held', true);
    END IF;
    UPDATE payment_orders
       SET held_reversal_kind = p_kind, held_reversal_amount_minor = p_amount_minor, held_reversal_at = now()
     WHERE id = v_row.id;
    RETURN jsonb_build_object('ok', true, 'order_id', v_row.id, 'held', true);
  END IF;

  IF v_row.status IN ('refunded', 'charged_back') THEN
    RETURN jsonb_build_object('ok', true, 'already', true, 'order_id', v_row.id, 'status', v_row.status);
  END IF;

  v_st := _apply_lava_reversal(v_row.id, p_kind, p_amount_minor);
  RETURN jsonb_build_object('ok', true, 'order_id', v_row.id, 'status', v_st);
END;
$$;

-- An order lava did not take: payment.failed (PAY-005), an invoice that
-- could not be made, or a pending checkout the reconcile finds expired
-- (PAY-007). created / pending -> failed / cancelled; anything else is
-- left as it is.
CREATE OR REPLACE FUNCTION close_payment_order(p_order UUID, p_status TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row payment_orders%ROWTYPE;
BEGIN
  IF p_status IS NULL OR p_status NOT IN ('failed', 'cancelled') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_status');
  END IF;
  SELECT * INTO v_row FROM payment_orders WHERE id = p_order FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'order_not_found');
  END IF;
  IF v_row.status = p_status THEN
    RETURN jsonb_build_object('ok', true, 'already', true);
  END IF;
  IF v_row.status NOT IN ('created', 'pending') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'bad_status', 'status', v_row.status);
  END IF;
  UPDATE payment_orders SET status = p_status WHERE id = p_order;
  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION _payment_orders_guard() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION create_payment_order(UUID, UUID, TEXT, TEXT) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION attach_lava_invoice(UUID, TEXT) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION _apply_lava_reversal(UUID, TEXT, INTEGER) FROM public, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION record_lava_payment(TEXT, TEXT, INTEGER, TEXT) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION record_lava_reversal(TEXT, TEXT, INTEGER) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION close_payment_order(UUID, TEXT) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION create_payment_order(UUID, UUID, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION attach_lava_invoice(UUID, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION record_lava_payment(TEXT, TEXT, INTEGER, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION record_lava_reversal(TEXT, TEXT, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION close_payment_order(UUID, TEXT) TO service_role;


-- == 6. delete_my_account: from 129, orders anonymised =====================
CREATE OR REPLACE FUNCTION delete_my_account()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me       UUID := auth.uid();
  v_blocking JSONB;
  v_voice    TEXT[];
  v_imp_objs TEXT[];
  v_imp_files TEXT[];
BEGIN
  IF v_me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  END IF;

  SELECT jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name))
    INTO v_blocking
  FROM groups g
  WHERE g.owner_id = v_me
    AND EXISTS (
      SELECT 1 FROM group_members m
      WHERE m.group_id = g.id AND m.user_id <> v_me
    );

  IF v_blocking IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'owns_groups', 'groups', v_blocking);
  END IF;

  DELETE FROM groups g
  WHERE g.owner_id = v_me
    AND NOT EXISTS (
      SELECT 1 FROM group_members m
      WHERE m.group_id = g.id AND m.user_id <> v_me
    );

  DELETE FROM group_members WHERE user_id = v_me;

  -- Every object under the caller's segment, sent or not.
  SELECT COALESCE(array_agg(o.name ORDER BY o.name), ARRAY[]::TEXT[])
    INTO v_voice
  FROM storage.objects o
  WHERE o.bucket_id = 'voice-recordings'
    AND (storage.foldername(o.name))[2] = v_me::text;
  INSERT INTO voice_object_deletions (object_name, reason)
  SELECT unnest(v_voice), 'account_deleted'
  ON CONFLICT (object_name) DO NOTHING;

  DELETE FROM voice_feedback f
  USING voice_submissions s
  WHERE s.id = f.submission_id AND s.user_id = v_me;
  -- PROG-012 (0235): the notebook, own notes and summaries included. The profile row stays, so
  -- the ON DELETE CASCADE from profiles would never fire.
  DELETE FROM notebook_entries         WHERE user_id = v_me;
  DELETE FROM notebook_summaries       WHERE user_id = v_me;
  DELETE FROM voice_submissions        WHERE user_id = v_me;
  -- WRITE-002 (0225 Decision 10): written answers and the feedback on them.
  DELETE FROM writing_feedback f
  USING writing_submissions s
  WHERE s.id = f.submission_id AND s.user_id = v_me;
  DELETE FROM writing_submissions      WHERE user_id = v_me;
  -- 129 (0313): the texts the caller checked with AI, with their feedback.
  DELETE FROM writing_checks           WHERE user_id = v_me;
  -- VOICE-011: the send ledger. The profile row stays, so its ON DELETE CASCADE never fires;
  -- analyses went with the takes above.
  DELETE FROM voice_analysis_sends     WHERE user_id = v_me;
  DELETE FROM run_final_comments       WHERE user_id = v_me;
  -- CNT-018 (docs/decisions/0203): the caller's course imports. The profile row stays, so the
  -- ON DELETE CASCADE would never fire. What the rows and the bucket still hold is returned
  -- for the route to remove (the voice_objects pattern); the daily sweep catches what fails.
  SELECT COALESCE(array_agg(o.name ORDER BY o.name), ARRAY[]::TEXT[])
    INTO v_imp_objs
  FROM storage.objects o
  WHERE o.bucket_id = 'course-imports'
    AND (storage.foldername(o.name))[1] = v_me::text;
  SELECT COALESCE(array_agg(c.anthropic_file_id), ARRAY[]::TEXT[])
    INTO v_imp_files
  FROM course_imports c
  WHERE c.user_id = v_me AND c.anthropic_file_id IS NOT NULL;
  DELETE FROM course_imports           WHERE user_id = v_me;

  DELETE FROM notifications            WHERE user_id = v_me;
  DELETE FROM notification_preferences WHERE user_id = v_me;
  DELETE FROM quiz_sessions            WHERE user_id = v_me;
  DELETE FROM lesson_attempts          WHERE user_id = v_me;
  DELETE FROM signup_acquisitions      WHERE user_id = v_me;
  DELETE FROM lesson_opens             WHERE user_id = v_me;
  -- 126 (0310): the clips the caller listened to.
  DELETE FROM lesson_listens           WHERE user_id = v_me;
  DELETE FROM run_invites              WHERE claimed_by = v_me;
  DELETE FROM run_enrolments           WHERE user_id = v_me;
  DELETE FROM course_entitlements      WHERE user_id = v_me;
  -- 131 (0315): the caller's orders stay for the accounts (amount, currency, status, dates)
  -- without the person: the buyer and the receipt email go, and every webhook delivery
  -- tied to those orders loses its payload, which carries the buyer's email.
  UPDATE payment_events
     SET payload = jsonb_build_object('redacted', 'account_deleted')
   WHERE order_id IN (SELECT id FROM payment_orders WHERE user_id = v_me);
  UPDATE payment_orders
     SET user_id = NULL, receipt_email = NULL
   WHERE user_id = v_me;
  -- 125 (0307): the caller's free-access passes, with the admin's note on them.
  DELETE FROM access_passes            WHERE user_id = v_me;
  -- TCH-001 (privacy-policy.md §9: "then deleted outright").
  DELETE FROM teacher_student_links    WHERE student_id = v_me OR teacher_id = v_me;
  DELETE FROM teacher_join_tokens      WHERE teacher_id = v_me;
  -- TCH-002: the caller's own groups (memberships cascade). Memberships of the
  -- caller as a student go with the link deletes above (trigger, section 3).
  DELETE FROM teacher_groups           WHERE teacher_id = v_me;
  -- TCH-004 (0144 Q4; privacy-policy.md §9): every conversation the caller is a
  -- party to, both sides. Messages (and anything a later card hangs off them)
  -- go with the conversation by ON DELETE CASCADE.
  DELETE FROM teacher_conversations    WHERE student_id = v_me OR teacher_id = v_me;
  -- TCH-005 (privacy-policy.md §9: "removed from the teacher's groups and homework"):
  -- the caller's own assignments (targets cascade) and, as a student, their direct
  -- targets. Group-derived homework ended with the 077 membership trigger.
  DELETE FROM homework_assignments     WHERE teacher_id = v_me;
  DELETE FROM homework_targets         WHERE student_id = v_me;
  -- TCH-007 (0154 Decision 8): the caller's seat, with its public name and the
  -- admin's notes. The profile row stays, so the cascade would not remove it.
  DELETE FROM author_seats             WHERE user_id = v_me;
  -- COH-016 (privacy-policy.md section 9: "delete your calendar feed token"). The profile
  -- row stays, so the ON DELETE CASCADE on the token table would never fire.
  DELETE FROM calendar_feed_tokens     WHERE user_id = v_me;
  -- COH-010 (privacy-policy.md section 9: "your Telegram chat id"). The profile row
  -- stays, so the ON DELETE CASCADE on these tables would never fire.
  DELETE FROM telegram_link_tokens     WHERE user_id = v_me;
  DELETE FROM telegram_links           WHERE user_id = v_me;

  UPDATE profiles
     SET full_name           = NULL,
         city                = NULL,
         display_name        = 'Deleted user',
         avatar_url          = NULL,
         leaderboard_opt_out = TRUE,
         deleted_at          = now()
   WHERE id = v_me;

  RETURN jsonb_build_object('ok', true, 'voice_objects', to_jsonb(v_voice),
                            'import_objects', to_jsonb(v_imp_objs), 'import_files', to_jsonb(v_imp_files));
END;
$$;

REVOKE ALL ON FUNCTION delete_my_account() FROM public, anon;
GRANT EXECUTE ON FUNCTION delete_my_account() TO authenticated;

COMMIT;
