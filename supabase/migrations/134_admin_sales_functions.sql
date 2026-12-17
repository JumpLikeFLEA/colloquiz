-- ============================================================
-- 134_admin_sales_functions.sql
--
-- PAY-010 (docs/decisions/0329; follows 0319 Decisions 3, 4 and 6, and
-- 0325): the Sales page and Course access stop reaching the service role.
--
-- PAY-007 read and wrote payment_orders and course_offers with the service
-- role behind one TypeScript admin check (serviceClientForAdmin), and told a
-- purchase from an admin grant with a service-role read of
-- course_entitlements.source. Every other admin page reads through a
-- SECURITY DEFINER function that raises for a non-admin (access_passes_list
-- 125, author_seats_list, admin_expenses_list 105). This migration gives the
-- Sales page the same boundary and moves the "purchased" state into 087's
-- function, so the app calls these under the user's own session.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time:
--   latest migration before this one        -> 133_voice_exercise_counts.sql
--   latest body of the account-delete RPC   -> 131_lava_payments.sql (not re-emitted here)
-- Re-emitted bodies, each from its latest definition:
--   teacher_grantable_courses   087 (adds the 'purchased' state, section 5)
-- REQUIRES 041 (courses, course_entitlements), 058 (revoked_at), 087,
-- 105 (_require_admin), 131 (course_offers, payment_orders).
--
-- ── 1. admin_sales_list(from, to, statuses, q, limit) ─────────────────────
-- The Orders tab's rows: one UTC month (from/to, half-open) or a search
-- across every month (statuses and/or q), newest first, at most 1000. q
-- matches the receipt email or the buyer's name, case-insensitively and
-- literally (% and _ are escaped), so a name search is no longer capped at 50
-- matching accounts (0325 Decision 5 and its revisit trigger).
--
-- ── 2. admin_sales_summary(stuck_before, chargeback_since) ───────────────
-- One JSONB: the first order's created_at (the month arrows' floor), money
-- kept across every month by currency (paid and partially_refunded, net of
-- reversed_minor: salesTotals() in lib/payments/sales.ts), and the attention
-- line's three counts (0325 Decision 8). The cut-offs are passed in: their
-- thresholds live, tested, in lib/payments/salesQuery.ts.
--
-- ── 3. admin_course_offers_list() ───────────────────────────────────────
-- Every self-paced course (any status) with its active offers, one row per
-- offer, or one row with NULL offer columns for a course with none. Cohort
-- courses are not sold here (0317 Decision 3).
--
-- ── 4. admin_set_course_offers(course, lava offer id, EUR, USD) ─────────
-- The price editor's save, now ONE transaction (0319 Decision 4's window,
-- "a moment in which the course shows no buy button", is gone). An offer
-- whose price and lava id are unchanged is kept; any other active offer for
-- that currency is retired (active = false, kept for the orders that point
-- at it) and a new row added. No row is ever edited but `active`. Both prices
-- NULL takes the course off sale. Saves for one course are serialised by a
-- transaction-scoped advisory lock, so two admins saving at once cannot both
-- add an active row (the partial unique index would refuse the second).
-- Returns {ok:true, changed} or {ok:false, error}: invalid_offer_id,
-- invalid_price, not_found, cohort_course. A non-admin is refused with an
-- exception (insufficient_privilege), like every other admin function.
--
-- ── 5. teacher_grantable_courses (re-emitted from 087) ──────────────────
-- 'purchased': an active entitlement with source = 'purchase'. 'other' now
-- means an active entitlement from anything else (an admin's grant).
-- Everything else is 087's body unchanged.
--
-- Grants: every function here is REVOKEd from PUBLIC and anon and EXECUTE
-- is granted to authenticated; the admin check is inside each one.
--
-- Not destructive: four new functions, one re-emitted function. No table,
-- column, index, policy or grant on a table changes; no row is touched at
-- migration time.
-- Safe to re-apply: CREATE OR REPLACE throughout.
-- ============================================================
BEGIN;

-- == 1. admin_sales_list ====================================================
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
         o.user_id, c.title, c.slug, p.display_name
  FROM payment_orders o
  LEFT JOIN courses  c ON c.id = o.course_id
  LEFT JOIN profiles p ON p.id = o.user_id
  WHERE (p_from IS NULL OR o.created_at >= p_from)
    AND (p_to   IS NULL OR o.created_at <  p_to)
    AND (p_statuses IS NULL OR o.status = ANY (p_statuses))
    AND (v_q = '' OR o.receipt_email ILIKE v_pat OR p.display_name ILIKE v_pat)
  ORDER BY o.created_at DESC, o.id DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 1000);
END;
$$;


-- == 2. admin_sales_summary =================================================
CREATE OR REPLACE FUNCTION admin_sales_summary(p_stuck_before TIMESTAMPTZ, p_chargeback_since TIMESTAMPTZ)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM _require_admin();

  RETURN jsonb_build_object(
    'earliest_at', (SELECT min(created_at) FROM payment_orders),
    'totals', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('currency', t.currency, 'amount_minor', t.amount_minor, 'count', t.n)
                       ORDER BY t.currency)
      FROM (
        SELECT currency, sum(amount_minor - reversed_minor)::BIGINT AS amount_minor, count(*) AS n
        FROM payment_orders
        WHERE status IN ('paid', 'partially_refunded')
        GROUP BY currency
      ) t
    ), '[]'::JSONB),
    'stuck', (SELECT count(*) FROM payment_orders
               WHERE status IN ('created', 'pending') AND created_at < p_stuck_before),
    'chargebacks', (SELECT count(*) FROM payment_orders
                     WHERE status = 'charged_back' AND reversed_at >= p_chargeback_since),
    'held', (SELECT count(*) FROM payment_orders WHERE held_reversal_kind IS NOT NULL)
  );
END;
$$;


-- == 3. admin_course_offers_list ============================================
CREATE OR REPLACE FUNCTION admin_course_offers_list()
RETURNS TABLE (
  course_id     UUID,
  title         TEXT,
  status        TEXT,
  offer_id      UUID,
  currency      TEXT,
  amount_minor  INTEGER,
  lava_offer_id TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
BEGIN
  PERFORM _require_admin();

  RETURN QUERY
  SELECT c.id, c.title, c.status, o.id, o.currency, o.amount_minor, o.lava_offer_id
  FROM courses c
  LEFT JOIN course_offers o ON o.course_id = c.id AND o.active
  WHERE c.format = 'self_paced'
  ORDER BY c.title, c.id, o.currency;
END;
$$;


-- == 4. admin_set_course_offers =============================================
CREATE OR REPLACE FUNCTION admin_set_course_offers(
  p_course        UUID,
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
  v_format  TEXT;
  v_lava    TEXT := btrim(COALESCE(p_lava_offer_id, ''));
  v_stop    BOOLEAN := p_eur IS NULL AND p_usd IS NULL;
  v_cur     TEXT;
  v_want    INTEGER;
  v_active  course_offers%ROWTYPE;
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

  SELECT format INTO v_format FROM courses WHERE id = p_course;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;
  IF v_format <> 'self_paced' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'cohort_course');
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('course_offers:' || p_course::text, 0));

  FOREACH v_cur IN ARRAY ARRAY['EUR', 'USD'] LOOP
    v_want := CASE v_cur WHEN 'EUR' THEN p_eur ELSE p_usd END;

    SELECT * INTO v_active FROM course_offers
     WHERE course_id = p_course AND currency = v_cur AND active;

    IF FOUND AND v_want IS NOT NULL
       AND v_active.amount_minor = v_want AND v_active.lava_offer_id = v_lava THEN
      CONTINUE;
    END IF;

    IF FOUND THEN
      UPDATE course_offers SET active = false WHERE id = v_active.id;
      v_changed := v_changed + 1;
    END IF;

    IF v_want IS NOT NULL THEN
      INSERT INTO course_offers (course_id, currency, amount_minor, lava_offer_id)
      VALUES (p_course, v_cur, v_want, v_lava);
      v_changed := v_changed + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'changed', v_changed);
END;
$$;


-- == 5. teacher_grantable_courses (re-emitted from 087) ====================
-- state: 'granted'     an active teacher-made grant (revocable)
--        'purchased'   an active entitlement from an in-app purchase (134)
--        'other'       an active entitlement from anything else (an admin)
--        'revoked'     a teacher-made grant that was revoked (grantable again)
--        'unavailable' revoked by someone else (a teacher cannot reopen it)
--        'none'        no entitlement row (grantable)
CREATE OR REPLACE FUNCTION teacher_grantable_courses(p_student UUID)
RETURNS TABLE (
  course_id  UUID,
  title      TEXT,
  status     TEXT,
  state      TEXT,
  granted_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id, c.title, c.status,
         CASE
           WHEN ce.user_id IS NULL THEN 'none'
           WHEN ce.revoked_at IS NULL AND ce.source = 'grant' AND ce.source_ref LIKE 'teacher:%' THEN 'granted'
           WHEN ce.revoked_at IS NULL AND ce.source = 'purchase' THEN 'purchased'
           WHEN ce.revoked_at IS NULL THEN 'other'
           WHEN ce.source = 'grant' AND ce.source_ref LIKE 'teacher:%' THEN 'revoked'
           ELSE 'unavailable'
         END,
         CASE WHEN ce.revoked_at IS NULL THEN ce.granted_at END
  FROM courses c
  LEFT JOIN course_entitlements ce ON ce.course_id = c.id AND ce.user_id = p_student
  WHERE c.format = 'self_paced'
    AND can_edit_course(c.id, (SELECT auth.uid()))
    AND _teacher_linked((SELECT auth.uid()), p_student)
    AND EXISTS (SELECT 1 FROM profiles p WHERE p.id = p_student AND p.deleted_at IS NULL)
  ORDER BY c.title, c.id;
$$;


-- == Grants =================================================================
DO $$
DECLARE
  f TEXT;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'admin_sales_list(TIMESTAMPTZ, TIMESTAMPTZ, TEXT[], TEXT, INTEGER)',
    'admin_sales_summary(TIMESTAMPTZ, TIMESTAMPTZ)',
    'admin_course_offers_list()',
    'admin_set_course_offers(UUID, TEXT, INTEGER, INTEGER)',
    'teacher_grantable_courses(UUID)'
  ] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f);
  END LOOP;
END;
$$;

COMMIT;
