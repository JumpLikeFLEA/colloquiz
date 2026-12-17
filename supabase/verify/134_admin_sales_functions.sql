-- ============================================================
-- supabase/verify/134_admin_sales_functions.sql
--
-- Full protocol for migration 134 (PAY-010, docs/decisions/0329). NOT a
-- migration: run as postgres, after 134 is applied. Seeds its own data and
-- ROLLS BACK. A failed assertion aborts with "PASS-134 FAIL: ...". Every
-- refusal of a non-admin is paired with the admin making the same call.
--
-- Safe against a database that already has real orders (hosted): the order
-- reads are scoped to this script's rows (a month in 2001, a search on its
-- own tag), and the summary is checked as a difference between a read
-- before and after the seed, inside this transaction.
-- ============================================================
BEGIN;

CREATE TEMP TABLE tally (cells INTEGER NOT NULL);
INSERT INTO tally VALUES (0);

-- Runs p_sql as the user (NULL = anon); its single text value, or 'ERR:<sqlstate>'.
CREATE FUNCTION pg_temp.run_as(p_user UUID, p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT; r TEXT := CASE WHEN p_user IS NULL THEN 'anon' ELSE 'authenticated' END;
BEGIN
  PERFORM set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object('sub', p_user, 'role', r))::text, true);
  PERFORM set_config('role', r, true);
  EXECUTE p_sql INTO v;
  PERFORM set_config('role', 'postgres', true);
  RETURN v;
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('role', 'postgres', true);
  RETURN 'ERR:' || SQLSTATE;
END;
$$;

CREATE FUNCTION pg_temp.check_eq(p_label TEXT, p_got TEXT, p_want TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE '% -> got % (want %)', p_label, p_got, p_want;
  UPDATE pg_temp.tally SET cells = cells + 1;
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'PASS-134 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- A course with no lessons; returns its id.
CREATE FUNCTION pg_temp.course(p_slug TEXT, p_format TEXT)
RETURNS UUID LANGUAGE plpgsql AS $$
DECLARE c UUID;
BEGIN
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES (p_slug, p_slug, 'A2', 'published', p_format, 's', 'c', true) RETURNING id INTO c;
  RETURN c;
END;
$$;

-- The summary as "EUR amount:count|USD amount:count|stuck|chargebacks|held" for difference checks.
CREATE FUNCTION pg_temp.summary(p_admin UUID)
RETURNS JSONB LANGUAGE sql AS $$
  SELECT pg_temp.run_as(p_admin, $q$ SELECT public.admin_sales_summary(TIMESTAMPTZ '2001-06-01', TIMESTAMPTZ '2001-01-01')::text $q$)::jsonb;
$$;

CREATE FUNCTION pg_temp.total(j JSONB, p_cur TEXT)
RETURNS BIGINT[] LANGUAGE sql AS $$
  SELECT COALESCE((SELECT ARRAY[(t->>'amount_minor')::bigint, (t->>'count')::bigint]
                     FROM jsonb_array_elements(j->'totals') t WHERE t->>'currency' = p_cur), ARRAY[0, 0]::bigint[]);
$$;

DO $$
DECLARE
  adm UUID := gen_random_uuid();  -- the admin: the positive control beside every refusal
  l   UUID := gen_random_uuid();  -- a learner (and a buyer)
  l2  UUID := gen_random_uuid();  -- a second buyer, named "Zebra Quux"
  t   UUID := gen_random_uuid();  -- a teacher who edits course A
  sp  UUID := gen_random_uuid();  -- t's student with an active purchase of A
  sa  UUID := gen_random_uuid();  -- t's student with an active admin grant on A
  sr  UUID := gen_random_uuid();  -- t's student whose purchase of A was refunded
  ca UUID; cb UUID; cc UUID; cz UUID;
  oe_old UUID; oe_new UUID; ou UUID;
  s0 JSONB; s1 JSONB; j JSONB;
  v TEXT;
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT u, 'authenticated', 'authenticated', tag || '-' || u || '@verify.test'
  FROM (VALUES (adm,'adm'),(l,'l'),(l2,'l2'),(t,'t'),(sp,'sp'),(sa,'sa'),(sr,'sr')) x(u, tag);
  UPDATE profiles SET role = 'admin' WHERE id = adm;
  UPDATE profiles SET display_name = 'Zebra Quux' WHERE id = l2;

  -- Before anything is seeded: the summary to difference against.
  s0 := pg_temp.summary(adm);

  ca := pg_temp.course('v134-a', 'self_paced');
  cb := pg_temp.course('v134-b', 'self_paced');   -- no offer
  cc := pg_temp.course('v134-c', 'cohort');
  INSERT INTO course_offers (course_id, lava_offer_id, currency, amount_minor) VALUES (ca, 'v134-off', 'EUR', 1900) RETURNING id INTO oe_old;
  INSERT INTO course_offers (course_id, lava_offer_id, currency, amount_minor) VALUES (ca, 'v134-off', 'USD', 2100) RETURNING id INTO ou;
  INSERT INTO course_offers (course_id, lava_offer_id, currency, amount_minor, active) VALUES (ca, 'v134-old', 'EUR', 900, false);

  -- Orders in February 2001 (no real order is that old), inserted directly with their final state.
  INSERT INTO payment_orders (user_id, course_id, offer_id, currency, amount_minor, receipt_email, status, reversed_minor, created_at, paid_at)
  VALUES
    (l,  ca, oe_old, 'EUR', 1900, 'v134-a@verify.test',  'paid',               0,   '2001-02-03', '2001-02-03'),
    (l,  ca, oe_old, 'EUR', 1900, 'v134-a@verify.test',  'partially_refunded', 400, '2001-02-04', '2001-02-04'),
    (l2, ca, ou,     'USD', 2100, 'v134xb@verify.test',  'paid',               0,   '2001-02-05', '2001-02-05'),
    (l2, ca, ou,     'USD', 2100, 'v134xb@verify.test',  'pending',            0,   '2001-02-06', NULL),
    (l,  ca, ou,     'USD', 2100, 'v134-a@verify.test',  'charged_back',       2100,'2001-02-07', '2001-02-07'),
    (l,  ca, oe_old, 'EUR', 1900, 'v134-a@verify.test',  'cancelled',          0,   '2001-03-01', NULL);
  UPDATE payment_orders SET reversed_at = '2001-02-20' WHERE receipt_email = 'v134-a@verify.test' AND status = 'charged_back';
  UPDATE payment_orders SET held_reversal_kind = 'refund_full', held_reversal_amount_minor = 2100, held_reversal_at = '2001-02-06'
   WHERE receipt_email = 'v134xb@verify.test' AND status = 'pending';

  PERFORM pg_temp.check_eq('seed: orders / offers on A / courses',
    (SELECT count(*) FROM payment_orders WHERE course_id = ca)::text || '/' ||
    (SELECT count(*) FROM course_offers WHERE course_id = ca)::text || '/' ||
    (SELECT count(*) FROM courses WHERE id IN (ca, cb, cc))::text, '6/3/3');

  -- ── 0. Grants ───────────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('admin functions anon may execute',
    COALESCE((SELECT string_agg(proname, ',') FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace
        AND proname IN ('admin_sales_list', 'admin_sales_summary', 'admin_course_offers_list', 'admin_set_course_offers')
        AND has_function_privilege('anon', oid, 'EXECUTE')), 'none'), 'none');
  PERFORM pg_temp.check_eq('admin functions authenticated may execute (the check is inside)',
    (SELECT string_agg(proname, ',' ORDER BY proname) FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace
        AND proname IN ('admin_sales_list', 'admin_sales_summary', 'admin_course_offers_list', 'admin_set_course_offers')
        AND has_function_privilege('authenticated', oid, 'EXECUTE') AND prosecdef),
    'admin_course_offers_list,admin_sales_list,admin_sales_summary,admin_set_course_offers');

  -- ── 1. admin_sales_list ────────────────────────────────────────────────
  v := $q$ SELECT count(*)::text FROM public.admin_sales_list(TIMESTAMPTZ '2001-02-01', TIMESTAMPTZ '2001-03-01', NULL, NULL, 1000) $q$;
  PERFORM pg_temp.check_eq('February 2001: anon / learner / admin',
    pg_temp.run_as(NULL, v) || '/' || pg_temp.run_as(l, v) || '/' || pg_temp.run_as(adm, v), 'ERR:42501/ERR:42501/5');
  PERFORM pg_temp.check_eq('...newest first: first and last status',
    pg_temp.run_as(adm, $q$ SELECT string_agg(status, ',') FROM (SELECT status FROM public.admin_sales_list(TIMESTAMPTZ '2001-02-01', TIMESTAMPTZ '2001-03-01', NULL, NULL, 1000)) x $q$),
    'charged_back,pending,paid,partially_refunded,paid');
  PERFORM pg_temp.check_eq('...a row carries course title, slug and buyer name',
    pg_temp.run_as(adm, $q$ SELECT course_title || '/' || course_slug || '/' || buyer_name FROM public.admin_sales_list(TIMESTAMPTZ '2001-02-05', TIMESTAMPTZ '2001-02-06', NULL, NULL, 10) $q$),
    'v134-a/v134-a/Zebra Quux');
  PERFORM pg_temp.check_eq('...the limit: 2 asked, 2 returned',
    pg_temp.run_as(adm, $q$ SELECT count(*)::text FROM public.admin_sales_list(TIMESTAMPTZ '2001-02-01', TIMESTAMPTZ '2001-03-01', NULL, NULL, 2) $q$), '2');
  PERFORM pg_temp.check_eq('search "V134-A@" across months (email, any case): learner / admin',
    pg_temp.run_as(l,   $q$ SELECT count(*)::text FROM public.admin_sales_list(NULL, NULL, NULL, 'V134-A@', 100) $q$) || '/' ||
    pg_temp.run_as(adm, $q$ SELECT count(*)::text FROM public.admin_sales_list(NULL, NULL, NULL, 'V134-A@', 100) $q$), 'ERR:42501/4');
  PERFORM pg_temp.check_eq('search "zebra" (the buyer''s name): admin',
    pg_temp.run_as(adm, $q$ SELECT count(*)::text FROM public.admin_sales_list(NULL, NULL, NULL, 'zebra', 100) $q$), '2');
  PERFORM pg_temp.check_eq('search "v134_" is literal: _ is not a wildcard (v134- and v134x would match it)',
    pg_temp.run_as(adm, $q$ SELECT count(*)::text FROM public.admin_sales_list(NULL, NULL, NULL, 'v134_', 100) $q$) || '/' ||
    pg_temp.run_as(adm, $q$ SELECT count(*)::text FROM public.admin_sales_list(NULL, NULL, NULL, 'v134', 100) $q$), '0/6');
  PERFORM pg_temp.check_eq('search "%" is literal, and a trailing backslash is not an error',
    pg_temp.run_as(adm, $q$ SELECT count(*)::text FROM public.admin_sales_list(TIMESTAMPTZ '2001-01-01', TIMESTAMPTZ '2002-01-01', NULL, '%', 100) $q$) || '/' ||
    pg_temp.run_as(adm, $q$ SELECT count(*)::text FROM public.admin_sales_list(TIMESTAMPTZ '2001-01-01', TIMESTAMPTZ '2002-01-01', NULL, 'v134\', 100) $q$), '0/0');
  PERFORM pg_temp.check_eq('status group paid+partially_refunded with search "v134"',
    pg_temp.run_as(adm, $q$ SELECT count(*)::text FROM public.admin_sales_list(NULL, NULL, ARRAY['paid','partially_refunded'], 'v134', 100) $q$), '3');

  -- ── 2. admin_sales_summary ─────────────────────────────────────────────
  PERFORM pg_temp.check_eq('summary: anon / learner',
    pg_temp.run_as(NULL, $q$ SELECT public.admin_sales_summary(now(), now())::text $q$) || '/' ||
    pg_temp.run_as(l,    $q$ SELECT public.admin_sales_summary(now(), now())::text $q$), 'ERR:42501/ERR:42501');
  s1 := pg_temp.summary(adm);
  PERFORM pg_temp.check_eq('admin: kept EUR amount:count added by the seed (1900 + 1900-400, 2 orders)',
    ((pg_temp.total(s1, 'EUR'))[1] - (pg_temp.total(s0, 'EUR'))[1])::text || ':' ||
    ((pg_temp.total(s1, 'EUR'))[2] - (pg_temp.total(s0, 'EUR'))[2])::text, '3400:2');
  PERFORM pg_temp.check_eq('admin: kept USD added (the paid one; the chargeback and the pending are not kept)',
    ((pg_temp.total(s1, 'USD'))[1] - (pg_temp.total(s0, 'USD'))[1])::text || ':' ||
    ((pg_temp.total(s1, 'USD'))[2] - (pg_temp.total(s0, 'USD'))[2])::text, '2100:1');
  PERFORM pg_temp.check_eq('admin: stuck before 2001-06 / chargebacks since 2001-01 / held, added by the seed',
    ((s1->>'stuck')::int - (s0->>'stuck')::int)::text || '/' ||
    ((s1->>'chargebacks')::int - (s0->>'chargebacks')::int)::text || '/' ||
    ((s1->>'held')::int - (s0->>'held')::int)::text, '1/1/1');
  PERFORM pg_temp.check_eq('admin: earliest order is the seeded one',
    (s1->>'earliest_at')::timestamptz::date::text, '2001-02-03');

  -- ── 3. admin_course_offers_list ────────────────────────────────────────
  v := format($q$ SELECT string_agg(title || ':' || COALESCE(currency || amount_minor, '-'), ',' ORDER BY title, currency)
                  FROM public.admin_course_offers_list() WHERE course_id IN (%L, %L, %L) $q$, ca, cb, cc);
  PERFORM pg_temp.check_eq('offers list: anon / learner / admin (active offers only, the cohort course not listed)',
    pg_temp.run_as(NULL, v) || '/' || pg_temp.run_as(l, v) || '/' || pg_temp.run_as(adm, v),
    'ERR:42501/ERR:42501/v134-a:EUR1900,v134-a:USD2100,v134-b:-');

  -- ── 4. admin_set_course_offers ─────────────────────────────────────────
  v := format($q$ SELECT public.admin_set_course_offers(%L, 'v134-off', 2500, 2100)::text $q$, ca);
  PERFORM pg_temp.check_eq('learner changes A''s EUR price: refused, and no row changed',
    pg_temp.run_as(l, v) || '/' ||
    (SELECT count(*) FROM course_offers WHERE course_id = ca AND active)::text || '/' ||
    (SELECT amount_minor::text FROM course_offers WHERE id = oe_old AND active), 'ERR:42501/2/1900');
  PERFORM pg_temp.check_eq('anon changes it: refused', pg_temp.run_as(NULL, v), 'ERR:42501');
  j := pg_temp.run_as(adm, v)::jsonb;
  PERFORM pg_temp.check_eq('admin changes it (positive control): result / changed', (j->>'ok') || '/' || (j->>'changed'), 'true/2');
  SELECT id INTO oe_new FROM course_offers WHERE course_id = ca AND currency = 'EUR' AND active;
  PERFORM pg_temp.check_eq('...old EUR offer inactive and kept / one new active EUR at 2500 / USD row untouched (same id)',
    (SELECT (NOT active)::text || ':' || amount_minor FROM course_offers WHERE id = oe_old) || '/' ||
    (SELECT count(*) FROM course_offers WHERE course_id = ca AND currency = 'EUR' AND active)::text || ':' ||
    (SELECT amount_minor::text FROM course_offers WHERE id = oe_new) || '/' ||
    (SELECT active::text FROM course_offers WHERE id = ou), 'true:1900/1:2500/true');
  PERFORM pg_temp.check_eq('...orders made at the old price still point at it, amount unchanged',
    (SELECT count(*) FROM payment_orders WHERE offer_id = oe_old AND amount_minor = 1900)::text, '3');
  j := pg_temp.run_as(adm, v)::jsonb;
  PERFORM pg_temp.check_eq('the same save again changes nothing', (j->>'ok') || '/' || (j->>'changed'), 'true/0');
  j := pg_temp.run_as(adm, format($q$ SELECT public.admin_set_course_offers(%L, 'v134-new', 2500, 2100)::text $q$, ca))::jsonb;
  PERFORM pg_temp.check_eq('a new lava offer id retires and re-adds both currencies', (j->>'changed') || '/' ||
    (SELECT string_agg(lava_offer_id, ',') FROM course_offers WHERE course_id = ca AND active), '4/v134-new,v134-new');
  PERFORM pg_temp.check_eq('refusals: cohort / unknown course / blank id / id with a space / price 0 / over 10000',
    (pg_temp.run_as(adm, format($q$ SELECT public.admin_set_course_offers(%L, 'x', 100, NULL)->>'error' $q$, cc))) || '/' ||
    (pg_temp.run_as(adm, format($q$ SELECT public.admin_set_course_offers(%L, 'x', 100, NULL)->>'error' $q$, gen_random_uuid()))) || '/' ||
    (pg_temp.run_as(adm, format($q$ SELECT public.admin_set_course_offers(%L, '  ', 100, NULL)->>'error' $q$, cb))) || '/' ||
    (pg_temp.run_as(adm, format($q$ SELECT public.admin_set_course_offers(%L, 'a b', 100, NULL)->>'error' $q$, cb))) || '/' ||
    (pg_temp.run_as(adm, format($q$ SELECT public.admin_set_course_offers(%L, 'x', 0, NULL)->>'error' $q$, cb))) || '/' ||
    (pg_temp.run_as(adm, format($q$ SELECT public.admin_set_course_offers(%L, 'x', NULL, 1000001)->>'error' $q$, cb))),
    'cohort_course/not_found/invalid_offer_id/invalid_offer_id/invalid_price/invalid_price');
  PERFORM pg_temp.check_eq('...and none of them wrote a row on B or the cohort course',
    (SELECT count(*) FROM course_offers WHERE course_id IN (cb, cc))::text, '0');
  j := pg_temp.run_as(adm, format($q$ SELECT public.admin_set_course_offers(%L, 'v134-b', NULL, 999)::text $q$, cb))::jsonb;
  PERFORM pg_temp.check_eq('admin prices B in USD only (positive control for the refusals)',
    (j->>'changed') || '/' || (SELECT string_agg(currency || amount_minor, ',') FROM course_offers WHERE course_id = cb AND active), '1/USD999');
  j := pg_temp.run_as(adm, format($q$ SELECT public.admin_set_course_offers(%L, NULL, NULL, NULL)::text $q$, ca))::jsonb;
  PERFORM pg_temp.check_eq('stop selling A: changed / active rows left / rows kept',
    (j->>'changed') || '/' || (SELECT count(*) FROM course_offers WHERE course_id = ca AND active)::text || '/' ||
    (SELECT count(*) FROM course_offers WHERE course_id = ca)::text, '2/0/6');

  -- ── 5. teacher_grantable_courses: 'purchased' vs 'other' ───────────────
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES (ca, t, t);
  INSERT INTO author_seats (user_id, kind, public_name) VALUES (t, 'teacher', 'Verify seat') ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO teacher_student_links (teacher_id, student_id, source) VALUES (t, sp, 'join_link'), (t, sa, 'join_link'), (t, sr, 'join_link');
  INSERT INTO course_entitlements (user_id, course_id, source, source_ref) VALUES (sp, ca, 'purchase', gen_random_uuid()::text), (sa, ca, 'grant', NULL);
  INSERT INTO course_entitlements (user_id, course_id, source, source_ref, revoked_at) VALUES (sr, ca, 'purchase', gen_random_uuid()::text, now());
  PERFORM pg_temp.check_eq('as t: the purchaser / the admin-granted / the refunded purchaser',
    pg_temp.run_as(t, format($q$ SELECT string_agg(state, ',' ORDER BY ord) FROM (
        SELECT 1 AS ord, state FROM public.teacher_grantable_courses(%L) WHERE course_id = %L
        UNION ALL SELECT 2, state FROM public.teacher_grantable_courses(%L) WHERE course_id = %L
        UNION ALL SELECT 3, state FROM public.teacher_grantable_courses(%L) WHERE course_id = %L) q $q$, sp, ca, sa, ca, sr, ca)),
    'purchased,other,unavailable');
  PERFORM pg_temp.check_eq('...the purchaser''s row carries its granted_at; a learner who is not t sees nothing',
    pg_temp.run_as(t, format($q$ SELECT (granted_at IS NOT NULL)::text FROM public.teacher_grantable_courses(%L) WHERE course_id = %L $q$, sp, ca)) || '/' ||
    pg_temp.run_as(l, format($q$ SELECT count(*)::text FROM public.teacher_grantable_courses(%L) $q$, sp)), 'true/0');

  RAISE NOTICE 'PASS-134: % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
