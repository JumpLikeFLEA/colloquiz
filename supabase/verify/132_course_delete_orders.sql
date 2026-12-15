-- ============================================================
-- supabase/verify/132_course_delete_orders.sql
--
-- PAY-008 full protocol for migration 132 (docs/decisions/0320). NOT a
-- migration: run it after 132 is applied, as the postgres role. It seeds its
-- own users, course, offer and order inside a transaction, asserts, and ends
-- in ROLLBACK, so it leaves nothing behind. Any failed assertion aborts with
-- "PAY-008 FAIL: ..."; success prints one "PAY-008 PASS" line.
--
-- Cases, on one draft self-paced course C (editor E, with a seat):
--   control before the order   -> blockers = []
--   a CANCELLED order on C      -> blockers = ["orders"] exactly;
--                                  delete_course answers not_deletable with
--                                  ["orders"] (not a 23503); C and the order
--                                  are still there
--   positive control: the same  -> blockers = []; delete_course ok; C is gone
--   course once the order (and
--   its offer) are removed
-- Cancelled is the case the card names: no entitlement exists, so before 132
-- nothing named the order and the foreign key (131, ON DELETE RESTRICT) was
-- what refused the delete.
-- ============================================================

BEGIN;

-- Call one of the two functions as p_user (an authenticated JWT).
CREATE FUNCTION pg_temp.as_user(p_user UUID, p_fn TEXT, p_course UUID, p_title TEXT DEFAULT NULL)
RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE v JSONB;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
  IF p_fn = 'blockers' THEN
    v := public.course_delete_blockers(p_course);
  ELSE
    v := public.delete_course(p_course, p_title);
  END IF;
  PERFORM set_config('role', 'postgres', true);
  RETURN v;
END;
$$;

DO $$
DECLARE
  v_e      UUID := gen_random_uuid();   -- editor
  v_l      UUID := gen_random_uuid();   -- buyer
  v_tag    TEXT := substr(replace(gen_random_uuid()::text, '-', ''), 1, 8);
  v_course UUID;
  v_title  TEXT;
  v_offer  UUID;
  v_order  UUID;
  v_res    JSONB;
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  VALUES (v_e, 'authenticated', 'authenticated', 'e-' || v_tag || '@verify.test'),
         (v_l, 'authenticated', 'authenticated', 'l-' || v_tag || '@verify.test');

  v_title := 'Verify ' || v_tag;
  INSERT INTO courses (slug, title, level, status, format)
  VALUES ('verify-' || v_tag, v_title, 'A2', 'draft', 'self_paced')
  RETURNING id INTO v_course;
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES (v_course, v_e, v_e);
  INSERT INTO author_seats (user_id, kind, public_name) VALUES (v_e, 'teacher', 'Verify seat')
  ON CONFLICT (user_id) DO NOTHING;

  -- Control: nothing blocks the bare draft.
  v_res := pg_temp.as_user(v_e, 'blockers', v_course);
  IF v_res->'blockers' IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'PAY-008 FAIL: control blockers = %', v_res;
  END IF;

  -- A cancelled order (the BEFORE UPDATE guard does not see an insert).
  INSERT INTO course_offers (course_id, lava_offer_id, currency, amount_minor)
  VALUES (v_course, 'verify-offer-' || v_tag, 'EUR', 1000)
  RETURNING id INTO v_offer;
  INSERT INTO payment_orders (user_id, course_id, offer_id, currency, amount_minor, status)
  VALUES (v_l, v_course, v_offer, 'EUR', 1000, 'cancelled')
  RETURNING id INTO v_order;
  IF EXISTS (SELECT 1 FROM course_entitlements WHERE course_id = v_course) THEN
    RAISE EXCEPTION 'PAY-008 FAIL: the seeded course has an entitlement';
  END IF;

  v_res := pg_temp.as_user(v_e, 'blockers', v_course);
  IF v_res->'blockers' IS DISTINCT FROM '["orders"]'::jsonb THEN
    RAISE EXCEPTION 'PAY-008 FAIL: blockers with a cancelled order = %', v_res;
  END IF;
  v_res := pg_temp.as_user(v_e, 'delete', v_course, v_title);
  IF v_res IS DISTINCT FROM '{"ok": false, "error": "not_deletable", "blockers": ["orders"]}'::jsonb THEN
    RAISE EXCEPTION 'PAY-008 FAIL: delete_course with a cancelled order = %', v_res;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM courses WHERE id = v_course)
     OR NOT EXISTS (SELECT 1 FROM payment_orders WHERE id = v_order) THEN
    RAISE EXCEPTION 'PAY-008 FAIL: the course or its order is gone after a refused delete';
  END IF;

  -- Positive control: the same course without the order is deleted.
  DELETE FROM payment_orders WHERE id = v_order;
  DELETE FROM course_offers WHERE id = v_offer;
  v_res := pg_temp.as_user(v_e, 'blockers', v_course);
  IF v_res->'blockers' IS DISTINCT FROM '[]'::jsonb THEN
    RAISE EXCEPTION 'PAY-008 FAIL: blockers after removing the order = %', v_res;
  END IF;
  v_res := pg_temp.as_user(v_e, 'delete', v_course, v_title);
  IF v_res IS DISTINCT FROM '{"ok": true}'::jsonb THEN
    RAISE EXCEPTION 'PAY-008 FAIL: delete_course without the order = %', v_res;
  END IF;
  IF EXISTS (SELECT 1 FROM courses WHERE id = v_course) THEN
    RAISE EXCEPTION 'PAY-008 FAIL: the course survived an ok delete';
  END IF;

  RAISE NOTICE 'PAY-008 PASS cancelled order -> not_deletable ["orders"], course kept; without it -> ok, course deleted';
END;
$$;

ROLLBACK;
