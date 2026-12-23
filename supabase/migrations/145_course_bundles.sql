-- ============================================================
-- 145_course_bundles.sql — PAY-011 (#412) with upgrade credit, for PROG-028 (#443)
-- (docs/decisions/0355, 0354; revisits 0323 Decision 3; 0317 Decision 3; 0315)
--
-- A bundle is one of the packages in lib/onboarding/routes.ts, sold as a set: "Three more
-- courses for €40 instead of €60". Its price depends on how many of its courses the learner
-- already owns (an active course_entitlements row, purchase or grant: owner, 2026-12-23; a
-- free-access pass is not ownership), and buying it opens only the courses they don't own.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time:
--   latest migration before this one        -> 144_vocab_speech.sql
--   latest body of the account-delete RPC   -> 136_vocabulary.sql (not re-emitted: no new
--                                              table holds a person; the orders it anonymises
--                                              are the same rows)
-- Re-emitted bodies, each from its latest definition:
--   _payment_orders_guard     131 (bundle_id and bundle_offer_id frozen too)
--   create_payment_order      131 (refuses while a pending bundle order would open the course)
--   _apply_lava_reversal      131 (revokes every row the order opened, bundle or course)
--   record_lava_payment       131 (a bundle order opens its listed courses not owned now)
--   course_delete_blockers    132 ('orders' counts a course listed on a bundle order; new
--                              'bundles' blocker)
--   admin_sales_list          134 (a bundle order's title is "Package: <title_en>", slug NULL)
-- Not re-emitted: attach_lava_invoice, record_lava_reversal, close_payment_order (they work
-- on the order row whatever it sells), admin_sales_summary (amounts only).
-- REQUIRES 041 (courses, course_entitlements), 058 (courses.format, revoked_at),
-- 105 (_require_admin), 119 (profiles), 131 (course_offers, payment_orders), 132, 134.
--
-- ── 1. Tables ──────────────────────────────────────────────────────────────
-- course_bundles        slug = the package key (p1..p6), EN and RU titles, active. A new
--                       bundle starts inactive: an admin turns it on once its offers exist.
-- course_bundle_items   the bundle's courses in order. A cohort course is refused (trigger;
--                       0317 Decision 3). course_id is ON DELETE RESTRICT, so a course in a
--                       bundle is not deleted from under its price: course_delete_blockers
--                       names it ('bundles').
-- bundle_offers         one lava product per bundle and owned count; one row per currency,
--                       at most one active per (bundle, owned_count, currency). Owned count 0
--                       is the full package price. Prices per owned count, not per course,
--                       rest on a package's courses sharing one price (0355 Decision 1).
-- payment_order_courses the courses a bundle order will open, written when the order is made
--                       (0355 Decision 3): a course bought separately before payment is not
--                       written twice, and a course added to the bundle later does not reach
--                       earlier buyers.
-- Reads: anyone reads active bundles, their items and their active offers (the What's next
-- page and the buy page show them); the buyer reads their own order's courses.
--
-- ── 2. payment_orders ─────────────────────────────────────────────────────
-- course_id and offer_id become nullable; bundle_id and bundle_offer_id are added; a CHECK
-- requires exactly one product: (course_id, offer_id) or (bundle_id, bundle_offer_id). Every
-- existing row has course_id and offer_id (both were NOT NULL), so none is made invalid.
-- At most one pending order per user and bundle (partial unique index), as per course.
--
-- ── 3. Functions ───────────────────────────────────────────────────────────
-- _bundle_state(bundle, user)          internal: the courses owned and left, or
--                                      bundle_unavailable (inactive, empty, or a course not
--                                      published or not self-paced). The one place the
--                                      credit rule lives: the quote and the order both call
--                                      it, so the price shown is the price charged.
-- bundle_quote(slug)                   anon / authenticated: the caller's owned count, the
--                                      courses left and the active offers for that count.
-- create_bundle_payment_order(user, bundle, currency, email)   service role. Errors:
--   user_not_found, bundle_not_found, bundle_unavailable, invalid_currency, invalid_email,
--   has_access (every course owned), no_offer (none for this owned count and currency),
--   order_pending (this bundle, with its id), other_order_pending (another open checkout
--   would open one of the courses left, with its id).
-- create_payment_order                 gains other_order_pending: a pending bundle order
--                                      lists the course.
-- Both create functions take the same per-course advisory locks (in course-id order on the
-- bundle path), so a course checkout and a bundle checkout for one learner are serialised.
-- record_lava_payment (bundle path)    one entitlement per listed course with no ACTIVE row:
--   inserted, or a revoked row reopened as this order's purchase. An active row (bought or
--   granted since the order was made) is left exactly as it is (0355 Decision 2), so a
--   refund of the bundle never closes a course bought on its own, and the reverse.
-- _apply_lava_reversal                 revokes source 'purchase' rows whose source_ref is the
--                                      order, the same rule as before for a course order.
-- admin_bundles_list / admin_save_bundle / admin_set_bundle_offers   the /studio/sales bundle
--   editor; the admin check is inside each (insufficient_privilege), like 134.
--
-- Known edge, recorded (0355): a teacher's grant counts as owned (the owner's rule), and a
-- teacher can still close it (087); the bundle does not take it over. A course order paid
-- after it was closed (lava may take money on a failed or cancelled invoice, 131) can still
-- meet an active bundle row; record_lava_payment's course path is unchanged and takes the row
-- over, as it does today for two course orders. Refunded by hand.
--
-- Not destructive: four new tables, two new columns, two columns made nullable, one CHECK
-- every existing row satisfies, new functions, re-emitted functions. No DROP TABLE/COLUMN, no
-- TRUNCATE, no UPDATE or DELETE of an existing row at migration time.
-- Safe to re-apply: IF NOT EXISTS, CREATE OR REPLACE, DROP ... IF EXISTS on the policies,
-- triggers and the CHECK this file creates before creating them.
-- ============================================================
BEGIN;

-- == 1. Tables ===============================================================
CREATE TABLE IF NOT EXISTS course_bundles (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  slug       TEXT        NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(slug) <= 64),
  title_en   TEXT        NOT NULL CHECK (length(btrim(title_en)) BETWEEN 1 AND 200),
  title_ru   TEXT        NOT NULL CHECK (length(btrim(title_ru)) BETWEEN 1 AND 200),
  active     BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS course_bundle_items (
  bundle_id UUID    NOT NULL REFERENCES course_bundles(id) ON DELETE CASCADE,
  course_id UUID    NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  position  INTEGER NOT NULL CHECK (position >= 0),
  PRIMARY KEY (bundle_id, course_id),
  UNIQUE (bundle_id, position)
);
CREATE INDEX IF NOT EXISTS course_bundle_items_course ON course_bundle_items (course_id);

CREATE TABLE IF NOT EXISTS bundle_offers (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  bundle_id     UUID        NOT NULL REFERENCES course_bundles(id) ON DELETE CASCADE,
  owned_count   INTEGER     NOT NULL CHECK (owned_count >= 0),
  provider      TEXT        NOT NULL DEFAULT 'lava' CHECK (provider = 'lava'),
  lava_offer_id TEXT        NOT NULL CHECK (length(btrim(lava_offer_id)) > 0),
  currency      TEXT        NOT NULL CHECK (currency IN ('EUR', 'USD')),
  amount_minor  INTEGER     NOT NULL CHECK (amount_minor > 0),
  active        BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS bundle_offers_one_active
  ON bundle_offers (bundle_id, owned_count, currency) WHERE active;

ALTER TABLE course_bundles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_bundle_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE bundle_offers       ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE course_bundles, course_bundle_items, bundle_offers FROM anon, authenticated;
GRANT SELECT ON TABLE course_bundles, course_bundle_items, bundle_offers TO anon, authenticated;

DROP POLICY IF EXISTS "course_bundles: read active" ON course_bundles;
CREATE POLICY "course_bundles: read active"
  ON course_bundles FOR SELECT
  USING (active);

DROP POLICY IF EXISTS "course_bundle_items: read active bundle" ON course_bundle_items;
CREATE POLICY "course_bundle_items: read active bundle"
  ON course_bundle_items FOR SELECT
  USING (EXISTS (SELECT 1 FROM course_bundles b WHERE b.id = bundle_id AND b.active));

DROP POLICY IF EXISTS "bundle_offers: read active" ON bundle_offers;
CREATE POLICY "bundle_offers: read active"
  ON bundle_offers FOR SELECT
  USING (active AND EXISTS (SELECT 1 FROM course_bundles b WHERE b.id = bundle_id AND b.active));

-- A cohort course is never in a bundle (0317 Decision 3).
CREATE OR REPLACE FUNCTION _course_bundle_items_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM courses WHERE id = NEW.course_id AND format = 'self_paced') THEN
    RAISE EXCEPTION 'bundle_cohort_course' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS course_bundle_items_guard ON course_bundle_items;
CREATE TRIGGER course_bundle_items_guard
  BEFORE INSERT OR UPDATE ON course_bundle_items
  FOR EACH ROW EXECUTE FUNCTION _course_bundle_items_guard();


-- == 2. payment_orders: a course or a bundle ===================================
ALTER TABLE payment_orders ALTER COLUMN course_id DROP NOT NULL;
ALTER TABLE payment_orders ALTER COLUMN offer_id  DROP NOT NULL;
ALTER TABLE payment_orders ADD COLUMN IF NOT EXISTS bundle_id       UUID REFERENCES course_bundles(id) ON DELETE RESTRICT;
ALTER TABLE payment_orders ADD COLUMN IF NOT EXISTS bundle_offer_id UUID REFERENCES bundle_offers(id)  ON DELETE RESTRICT;

ALTER TABLE payment_orders DROP CONSTRAINT IF EXISTS payment_orders_one_product;
ALTER TABLE payment_orders ADD CONSTRAINT payment_orders_one_product CHECK (
     (course_id IS NOT NULL AND offer_id IS NOT NULL AND bundle_id IS NULL AND bundle_offer_id IS NULL)
  OR (course_id IS NULL AND offer_id IS NULL AND bundle_id IS NOT NULL AND bundle_offer_id IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_orders_one_pending_bundle
  ON payment_orders (user_id, bundle_id) WHERE status = 'pending' AND bundle_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS payment_orders_bundle ON payment_orders (bundle_id);

CREATE TABLE IF NOT EXISTS payment_order_courses (
  order_id  UUID NOT NULL REFERENCES payment_orders(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  PRIMARY KEY (order_id, course_id)
);
CREATE INDEX IF NOT EXISTS payment_order_courses_course ON payment_order_courses (course_id);

ALTER TABLE payment_order_courses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE payment_order_courses FROM anon, authenticated;
GRANT SELECT ON TABLE payment_order_courses TO authenticated;

DROP POLICY IF EXISTS "payment_order_courses: buyer read" ON payment_order_courses;
CREATE POLICY "payment_order_courses: buyer read"
  ON payment_order_courses FOR SELECT
  USING (EXISTS (SELECT 1 FROM payment_orders o
                  WHERE o.id = order_id AND o.user_id = (SELECT auth.uid())));

-- Re-emitted from 131: the bundle columns are frozen like the course columns.
CREATE OR REPLACE FUNCTION _payment_orders_guard()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.course_id       IS DISTINCT FROM OLD.course_id
  OR NEW.offer_id        IS DISTINCT FROM OLD.offer_id
  OR NEW.bundle_id       IS DISTINCT FROM OLD.bundle_id
  OR NEW.bundle_offer_id IS DISTINCT FROM OLD.bundle_offer_id
  OR NEW.currency        IS DISTINCT FROM OLD.currency
  OR NEW.amount_minor    IS DISTINCT FROM OLD.amount_minor
  OR NEW.created_at      IS DISTINCT FROM OLD.created_at THEN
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


-- == 3. Functions ===============================================================

-- The credit rule, in one place. p_user NULL (a visitor) owns nothing.
-- {ok:true, owned:[course ids], left:[course ids in bundle order]} or
-- {ok:false, error:'bundle_not_found' | 'bundle_unavailable'}.
CREATE OR REPLACE FUNCTION _bundle_state(p_bundle UUID, p_user UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_active BOOLEAN;
BEGIN
  SELECT active INTO v_active FROM course_bundles WHERE id = p_bundle;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'bundle_not_found');
  END IF;
  IF NOT v_active
     OR NOT EXISTS (SELECT 1 FROM course_bundle_items WHERE bundle_id = p_bundle)
     OR EXISTS (SELECT 1 FROM course_bundle_items i JOIN courses c ON c.id = i.course_id
                 WHERE i.bundle_id = p_bundle
                   AND (c.status <> 'published' OR c.format <> 'self_paced')) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'bundle_unavailable');
  END IF;

  RETURN (
    SELECT jsonb_build_object(
      'ok', true,
      'owned', COALESCE(jsonb_agg(i.course_id ORDER BY i.position) FILTER (WHERE e.user_id IS NOT NULL), '[]'::JSONB),
      'left',  COALESCE(jsonb_agg(i.course_id ORDER BY i.position) FILTER (WHERE e.user_id IS NULL), '[]'::JSONB))
    FROM course_bundle_items i
    LEFT JOIN course_entitlements e
      ON e.course_id = i.course_id AND e.user_id = p_user AND e.revoked_at IS NULL
    WHERE i.bundle_id = p_bundle
  );
END;
$$;

-- What the caller would pay for a bundle now. {ok:true, bundle_id, owned_count, left:[ids],
-- offers:[{currency, amount_minor}]} (offers empty: no price for this owned count), or
-- {ok:false, error:'bundle_not_found' | 'bundle_unavailable'}.
CREATE OR REPLACE FUNCTION bundle_quote(p_slug TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bundle UUID;
  v_state  JSONB;
  v_owned  INTEGER;
BEGIN
  SELECT id INTO v_bundle FROM course_bundles WHERE slug = p_slug;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'bundle_not_found');
  END IF;
  v_state := _bundle_state(v_bundle, (SELECT auth.uid()));
  IF NOT (v_state->>'ok')::BOOLEAN THEN
    RETURN v_state;
  END IF;
  v_owned := jsonb_array_length(v_state->'owned');
  RETURN jsonb_build_object(
    'ok', true, 'bundle_id', v_bundle, 'owned_count', v_owned, 'left', v_state->'left',
    'offers', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('currency', currency, 'amount_minor', amount_minor) ORDER BY currency)
      FROM bundle_offers
      WHERE bundle_id = v_bundle AND owned_count = v_owned AND active
    ), '[]'::JSONB));
END;
$$;

-- A new order for the courses of a bundle the buyer does not own, at the offer for their
-- owned count. Same shape and rules as create_payment_order (131): a 'created' order for the
-- same bundle never reached lava and is cancelled; a 'pending' one is refused with its id.
CREATE OR REPLACE FUNCTION create_bundle_payment_order(p_user UUID, p_bundle UUID, p_currency TEXT, p_email TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email   TEXT := lower(btrim(COALESCE(p_email, '')));
  v_state   JSONB;
  v_left    UUID[];
  v_offer   bundle_offers%ROWTYPE;
  v_course  UUID;
  v_pending UUID;
  v_order   UUID;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = p_user AND deleted_at IS NULL) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'user_not_found');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM course_bundles WHERE id = p_bundle) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'bundle_not_found');
  END IF;
  IF p_currency IS NULL OR p_currency NOT IN ('EUR', 'USD') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_currency');
  END IF;
  IF length(v_email) NOT BETWEEN 3 AND 320 OR v_email !~ '^[^@\s]+@[^@\s]+$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_email');
  END IF;

  -- The same per-course locks create_payment_order takes, in one order, then the bundle's.
  FOR v_course IN SELECT course_id FROM course_bundle_items WHERE bundle_id = p_bundle ORDER BY course_id LOOP
    PERFORM pg_advisory_xact_lock(hashtextextended('payment_order:' || p_user::text || ':' || v_course::text, 0));
  END LOOP;
  PERFORM pg_advisory_xact_lock(hashtextextended('payment_bundle:' || p_user::text || ':' || p_bundle::text, 0));

  v_state := _bundle_state(p_bundle, p_user);
  IF NOT (v_state->>'ok')::BOOLEAN THEN
    RETURN v_state;
  END IF;
  SELECT COALESCE(array_agg(x::UUID ORDER BY n), ARRAY[]::UUID[]) INTO v_left
    FROM jsonb_array_elements_text(v_state->'left') WITH ORDINALITY AS t(x, n);
  IF cardinality(v_left) = 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'has_access');
  END IF;

  SELECT * INTO v_offer FROM bundle_offers
   WHERE bundle_id = p_bundle AND currency = p_currency AND active
     AND owned_count = jsonb_array_length(v_state->'owned');
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'no_offer');
  END IF;

  SELECT id INTO v_pending FROM payment_orders
   WHERE user_id = p_user AND bundle_id = p_bundle AND status = 'pending';
  IF FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'order_pending', 'order_id', v_pending);
  END IF;

  -- Another open checkout would open one of these courses: a course order, or another
  -- bundle's order that lists it.
  SELECT o.id INTO v_pending FROM payment_orders o
   WHERE o.user_id = p_user AND o.status = 'pending'
     AND (o.course_id = ANY (v_left)
          OR EXISTS (SELECT 1 FROM payment_order_courses pc
                      WHERE pc.order_id = o.id AND pc.course_id = ANY (v_left)))
   ORDER BY o.created_at
   LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'other_order_pending', 'order_id', v_pending);
  END IF;

  UPDATE payment_orders SET status = 'cancelled'
   WHERE user_id = p_user AND bundle_id = p_bundle AND status = 'created';

  INSERT INTO payment_orders (user_id, bundle_id, bundle_offer_id, currency, amount_minor, receipt_email)
  VALUES (p_user, p_bundle, v_offer.id, v_offer.currency, v_offer.amount_minor, v_email)
  RETURNING id INTO v_order;

  INSERT INTO payment_order_courses (order_id, course_id)
  SELECT v_order, unnest(v_left);

  RETURN jsonb_build_object('ok', true, 'order_id', v_order, 'offer_id', v_offer.id,
                            'lava_offer_id', v_offer.lava_offer_id,
                            'currency', v_offer.currency, 'amount_minor', v_offer.amount_minor,
                            'courses', to_jsonb(v_left));
END;
$$;

-- Re-emitted from 131: one added refusal, other_order_pending, when a pending bundle order
-- lists this course. Everything else is 131's body.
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

  -- 145: a pending bundle order that would open this course.
  SELECT o.id INTO v_pending FROM payment_orders o
    JOIN payment_order_courses pc ON pc.order_id = o.id
   WHERE o.user_id = p_user AND o.status = 'pending' AND pc.course_id = p_course
   ORDER BY o.created_at
   LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'other_order_pending', 'order_id', v_pending);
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

-- Re-emitted from 131. Revokes only what this order opened: source 'purchase' and
-- source_ref = the order id (for a course order, also that course, as before).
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
       AND (v_row.bundle_id IS NOT NULL OR course_id = v_row.course_id)
       AND source = 'purchase'
       AND source_ref = p_order::text
       AND revoked_at IS NULL;
  END IF;
  RETURN v_status;
END;
$$;

-- Re-emitted from 131. A course order is unchanged. A bundle order opens each course listed
-- on it (payment_order_courses) that has no ACTIVE entitlement now: a new row, or a revoked
-- row reopened as this order's purchase. An active row is left as it is (0355 Decision 2).
-- 'opened' in the result is how many rows the bundle wrote.
CREATE OR REPLACE FUNCTION record_lava_payment(p_invoice_id TEXT, p_contract_id TEXT, p_amount_minor INTEGER, p_currency TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row    payment_orders%ROWTYPE;
  v_held   TEXT;
  v_opened INTEGER := 0;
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

  IF v_row.user_id IS NOT NULL AND v_row.bundle_id IS NULL THEN
    INSERT INTO course_entitlements (user_id, course_id, source, source_ref)
    VALUES (v_row.user_id, v_row.course_id, 'purchase', v_row.id::text)
    ON CONFLICT (user_id, course_id) DO UPDATE
       SET source = 'purchase', source_ref = EXCLUDED.source_ref,
           revoked_at = NULL, granted_at = now();
  ELSIF v_row.user_id IS NOT NULL THEN
    INSERT INTO course_entitlements (user_id, course_id, source, source_ref)
    SELECT v_row.user_id, pc.course_id, 'purchase', v_row.id::text
      FROM payment_order_courses pc
     WHERE pc.order_id = v_row.id
    ON CONFLICT (user_id, course_id) DO UPDATE
       SET source = 'purchase', source_ref = EXCLUDED.source_ref,
           revoked_at = NULL, granted_at = now()
     WHERE course_entitlements.revoked_at IS NOT NULL;
    GET DIAGNOSTICS v_opened = ROW_COUNT;
  END IF;

  IF v_row.held_reversal_kind IS NOT NULL THEN
    v_held := _apply_lava_reversal(v_row.id, v_row.held_reversal_kind, v_row.held_reversal_amount_minor);
    UPDATE payment_orders
       SET held_reversal_kind = NULL, held_reversal_amount_minor = NULL, held_reversal_at = NULL
     WHERE id = v_row.id;
    RETURN jsonb_build_object('ok', true, 'order_id', v_row.id, 'status', v_held, 'held_applied', true,
                              'opened', v_opened);
  END IF;
  RETURN jsonb_build_object('ok', true, 'order_id', v_row.id, 'status', 'paid', 'opened', v_opened);
END;
$$;

REVOKE ALL ON FUNCTION _course_bundle_items_guard() FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION _bundle_state(UUID, UUID) FROM public, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION bundle_quote(TEXT) FROM public;
REVOKE ALL ON FUNCTION create_bundle_payment_order(UUID, UUID, TEXT, TEXT) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION bundle_quote(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION create_bundle_payment_order(UUID, UUID, TEXT, TEXT) TO service_role;
-- The re-emitted 131 functions keep their grants (CREATE OR REPLACE keeps the ACL); restated.
REVOKE ALL ON FUNCTION create_payment_order(UUID, UUID, TEXT, TEXT) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION _apply_lava_reversal(UUID, TEXT, INTEGER) FROM public, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION record_lava_payment(TEXT, TEXT, INTEGER, TEXT) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION create_payment_order(UUID, UUID, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION record_lava_payment(TEXT, TEXT, INTEGER, TEXT) TO service_role;


-- == 4. course_delete_blockers (re-emitted from 132) =========================
-- 'orders' also counts a bundle order that lists the course (RESTRICT, like
-- payment_orders.course_id); 'bundles' is new: the course is in a bundle (RESTRICT).
CREATE OR REPLACE FUNCTION course_delete_blockers(p_course_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me       UUID := (SELECT auth.uid());
  v_status   TEXT;
  v_blockers TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF NOT can_edit_course(p_course_id, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  SELECT status INTO v_status FROM courses WHERE id = p_course_id;
  IF v_status IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'course_not_found');
  END IF;

  IF v_status = 'published' THEN
    v_blockers := array_append(v_blockers, 'published');
  END IF;
  IF EXISTS (SELECT 1 FROM course_entitlements WHERE course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'entitlements');
  END IF;
  IF EXISTS (SELECT 1 FROM payment_orders WHERE course_id = p_course_id)
  OR EXISTS (SELECT 1 FROM payment_order_courses WHERE course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'orders');
  END IF;
  IF EXISTS (SELECT 1 FROM course_bundle_items WHERE course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'bundles');
  END IF;
  IF EXISTS (SELECT 1 FROM run_enrolments e JOIN course_runs r ON r.id = e.run_id
             WHERE r.course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'enrolments');
  END IF;
  IF EXISTS (SELECT 1 FROM run_invites i JOIN course_runs r ON r.id = i.run_id
             WHERE r.course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'invites');
  END IF;
  IF EXISTS (SELECT 1 FROM voice_submissions s
             WHERE s.course_id = p_course_id
                OR s.lesson_id IN (SELECT id FROM lessons WHERE course_id = p_course_id)
                OR s.lesson_version_id IN (SELECT v.id FROM lesson_versions v
                                           JOIN lessons l ON l.id = v.lesson_id
                                           WHERE l.course_id = p_course_id)) THEN
    v_blockers := array_append(v_blockers, 'recordings');
  END IF;
  IF EXISTS (SELECT 1 FROM writing_submissions s
             WHERE s.course_id = p_course_id
                OR s.lesson_id IN (SELECT id FROM lessons WHERE course_id = p_course_id)
                OR s.lesson_version_id IN (SELECT v.id FROM lesson_versions v
                                           JOIN lessons l ON l.id = v.lesson_id
                                           WHERE l.course_id = p_course_id)) THEN
    v_blockers := array_append(v_blockers, 'written_answers');
  END IF;
  IF EXISTS (SELECT 1 FROM run_final_comments c
             WHERE c.course_id = p_course_id
                OR c.run_id IN (SELECT id FROM course_runs WHERE course_id = p_course_id)) THEN
    v_blockers := array_append(v_blockers, 'final_comments');
  END IF;
  IF EXISTS (SELECT 1 FROM lesson_attempts a
             JOIN lesson_versions v ON v.id = a.lesson_version_id
             JOIN lessons l ON l.id = v.lesson_id
             WHERE l.course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'attempts');
  END IF;
  IF EXISTS (SELECT 1 FROM lesson_opens o JOIN lessons l ON l.id = o.lesson_id
             WHERE l.course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'opens');
  END IF;
  IF EXISTS (SELECT 1 FROM signup_acquisitions WHERE course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'signups');
  END IF;
  IF EXISTS (SELECT 1 FROM pending_claims pc, jsonb_array_elements(pc.payload) AS item
             WHERE pc.expires_at > now()
               AND jsonb_typeof(item) = 'object'
               AND item->>'lesson_version_id' IN (SELECT v.id::text FROM lesson_versions v
                                                  JOIN lessons l ON l.id = v.lesson_id
                                                  WHERE l.course_id = p_course_id)) THEN
    v_blockers := array_append(v_blockers, 'pending_claims');
  END IF;

  RETURN jsonb_build_object('ok', true, 'blockers', to_jsonb(v_blockers));
END;
$$;

REVOKE ALL ON FUNCTION course_delete_blockers(UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION course_delete_blockers(UUID) TO authenticated;


-- == 5. Admin: the Sales page ===================================================

-- Re-emitted from 134: a bundle order's title is "Package: <title_en>", its slug NULL.
CREATE OR REPLACE FUNCTION admin_sales_list(
  p_from     TIMESTAMPTZ DEFAULT NULL,
  p_to       TIMESTAMPTZ DEFAULT NULL,
  p_statuses TEXT[]      DEFAULT NULL,
  p_q        TEXT        DEFAULT NULL,
  p_limit    INTEGER     DEFAULT 100
)
RETURNS TABLE (
  id                         UUID,
  status                     TEXT,
  currency                   TEXT,
  amount_minor               INTEGER,
  reversed_minor             INTEGER,
  created_at                 TIMESTAMPTZ,
  paid_at                    TIMESTAMPTZ,
  reversed_at                TIMESTAMPTZ,
  receipt_email              TEXT,
  lava_invoice_id            TEXT,
  held_reversal_kind         TEXT,
  held_reversal_amount_minor INTEGER,
  held_reversal_at           TIMESTAMPTZ,
  user_id                    UUID,
  course_title               TEXT,
  course_slug                TEXT,
  buyer_name                 TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_q   TEXT := btrim(COALESCE(p_q, ''));
  v_pat TEXT;
BEGIN
  PERFORM _require_admin();

  v_pat := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  RETURN QUERY
  SELECT o.id, o.status, o.currency, o.amount_minor, o.reversed_minor,
         o.created_at, o.paid_at, o.reversed_at, o.receipt_email, o.lava_invoice_id,
         o.held_reversal_kind, o.held_reversal_amount_minor, o.held_reversal_at,
         o.user_id, COALESCE(c.title, 'Package: ' || bd.title_en), c.slug, p.display_name
  FROM payment_orders o
  LEFT JOIN courses        c  ON c.id = o.course_id
  LEFT JOIN course_bundles bd ON bd.id = o.bundle_id
  LEFT JOIN profiles       p  ON p.id = o.user_id
  WHERE (p_from IS NULL OR o.created_at >= p_from)
    AND (p_to   IS NULL OR o.created_at <  p_to)
    AND (p_statuses IS NULL OR o.status = ANY (p_statuses))
    AND (v_q = '' OR o.receipt_email ILIKE v_pat OR p.display_name ILIKE v_pat)
  ORDER BY o.created_at DESC, o.id DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 1000);
END;
$$;

-- Every bundle (active or not) with its courses and active offers, as one JSONB array:
-- [{id, slug, title_en, title_ru, active,
--   courses:[{course_id, title, slug, status, position}],
--   offers:[{owned_count, currency, amount_minor, lava_offer_id}]}].
CREATE OR REPLACE FUNCTION admin_bundles_list()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM _require_admin();

  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object(
      'id', b.id, 'slug', b.slug, 'title_en', b.title_en, 'title_ru', b.title_ru, 'active', b.active,
      'courses', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('course_id', c.id, 'title', c.title, 'slug', c.slug,
                                            'status', c.status, 'position', i.position)
                         ORDER BY i.position)
        FROM course_bundle_items i JOIN courses c ON c.id = i.course_id
        WHERE i.bundle_id = b.id), '[]'::JSONB),
      'offers', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('owned_count', f.owned_count, 'currency', f.currency,
                                            'amount_minor', f.amount_minor, 'lava_offer_id', f.lava_offer_id)
                         ORDER BY f.owned_count, f.currency)
        FROM bundle_offers f
        WHERE f.bundle_id = b.id AND f.active), '[]'::JSONB))
      ORDER BY b.slug)
    FROM course_bundles b
  ), '[]'::JSONB);
END;
$$;

-- Creates the bundle for a package key, or updates it: titles, active, and its courses in
-- the order given (the list replaces the old one). Earlier orders keep the courses listed on
-- them. Returns {ok:true, bundle_id} or {ok:false, error}: invalid_slug, invalid_title,
-- no_courses, duplicate_course, not_found (a course), cohort_course.
CREATE OR REPLACE FUNCTION admin_save_bundle(
  p_slug     TEXT,
  p_title_en TEXT,
  p_title_ru TEXT,
  p_courses  UUID[],
  p_active   BOOLEAN
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_slug   TEXT := btrim(COALESCE(p_slug, ''));
  v_en     TEXT := btrim(COALESCE(p_title_en, ''));
  v_ru     TEXT := btrim(COALESCE(p_title_ru, ''));
  v_bundle UUID;
BEGIN
  PERFORM _require_admin();

  IF v_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR length(v_slug) > 64 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_slug');
  END IF;
  IF length(v_en) NOT BETWEEN 1 AND 200 OR length(v_ru) NOT BETWEEN 1 AND 200 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_title');
  END IF;
  IF p_courses IS NULL OR cardinality(p_courses) = 0 OR array_position(p_courses, NULL) IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'no_courses');
  END IF;
  IF (SELECT count(DISTINCT x) FROM unnest(p_courses) x) <> cardinality(p_courses) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'duplicate_course');
  END IF;
  IF (SELECT count(*) FROM courses WHERE id = ANY (p_courses)) <> cardinality(p_courses) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;
  IF EXISTS (SELECT 1 FROM courses WHERE id = ANY (p_courses) AND format <> 'self_paced') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'cohort_course');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('course_bundle:' || v_slug, 0));

  INSERT INTO course_bundles (slug, title_en, title_ru, active)
  VALUES (v_slug, v_en, v_ru, COALESCE(p_active, false))
  ON CONFLICT (slug) DO UPDATE
     SET title_en = EXCLUDED.title_en, title_ru = EXCLUDED.title_ru, active = EXCLUDED.active
  RETURNING id INTO v_bundle;

  DELETE FROM course_bundle_items WHERE bundle_id = v_bundle;
  INSERT INTO course_bundle_items (bundle_id, course_id, position)
  SELECT v_bundle, x, (n - 1)::INTEGER FROM unnest(p_courses) WITH ORDINALITY AS t(x, n);

  RETURN jsonb_build_object('ok', true, 'bundle_id', v_bundle);
END;
$$;

-- The price editor for one owned count of a bundle, as admin_set_course_offers (134) is for a
-- course: one lava offer id for both currencies; an unchanged offer is kept, any other active
-- offer for that currency retired (kept for the orders that point at it) and a new row added;
-- both prices NULL takes that owned count off sale. Returns {ok:true, changed} or
-- {ok:false, error}: invalid_offer_id, invalid_price, invalid_owned_count, not_found.
CREATE OR REPLACE FUNCTION admin_set_bundle_offers(
  p_bundle        UUID,
  p_owned_count   INTEGER,
  p_lava_offer_id TEXT,
  p_eur           INTEGER,
  p_usd           INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lava    TEXT := btrim(COALESCE(p_lava_offer_id, ''));
  v_stop    BOOLEAN := p_eur IS NULL AND p_usd IS NULL;
  v_items   INTEGER;
  v_cur     TEXT;
  v_want    INTEGER;
  v_active  bundle_offers%ROWTYPE;
  v_changed INTEGER := 0;
BEGIN
  PERFORM _require_admin();

  IF NOT v_stop THEN
    IF v_lava = '' OR length(v_lava) > 200 OR v_lava ~ '\s' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'invalid_offer_id');
    END IF;
    IF (p_eur IS NOT NULL AND (p_eur <= 0 OR p_eur > 1000000))
    OR (p_usd IS NOT NULL AND (p_usd <= 0 OR p_usd > 1000000)) THEN
      RETURN jsonb_build_object('ok', false, 'error', 'invalid_price');
    END IF;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM course_bundles WHERE id = p_bundle) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;
  SELECT count(*) INTO v_items FROM course_bundle_items WHERE bundle_id = p_bundle;
  -- Owned count v_items means nothing is left to sell.
  IF p_owned_count IS NULL OR p_owned_count < 0 OR p_owned_count >= v_items THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_owned_count');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('bundle_offers:' || p_bundle::text || ':' || p_owned_count::text, 0));

  FOREACH v_cur IN ARRAY ARRAY['EUR', 'USD'] LOOP
    v_want := CASE v_cur WHEN 'EUR' THEN p_eur ELSE p_usd END;

    SELECT * INTO v_active FROM bundle_offers
     WHERE bundle_id = p_bundle AND owned_count = p_owned_count AND currency = v_cur AND active;

    IF FOUND AND v_want IS NOT NULL
       AND v_active.amount_minor = v_want AND v_active.lava_offer_id = v_lava THEN
      CONTINUE;
    END IF;

    IF FOUND THEN
      UPDATE bundle_offers SET active = false WHERE id = v_active.id;
      v_changed := v_changed + 1;
    END IF;

    IF v_want IS NOT NULL THEN
      INSERT INTO bundle_offers (bundle_id, owned_count, currency, amount_minor, lava_offer_id)
      VALUES (p_bundle, p_owned_count, v_cur, v_want, v_lava);
      v_changed := v_changed + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'changed', v_changed);
END;
$$;

DO $$
DECLARE
  f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'admin_sales_list(TIMESTAMPTZ, TIMESTAMPTZ, TEXT[], TEXT, INTEGER)',
    'admin_bundles_list()',
    'admin_save_bundle(TEXT, TEXT, TEXT, UUID[], BOOLEAN)',
    'admin_set_bundle_offers(UUID, INTEGER, TEXT, INTEGER, INTEGER)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END;
$$;

COMMIT;
