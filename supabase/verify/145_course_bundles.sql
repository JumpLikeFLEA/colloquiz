-- ============================================================
-- supabase/verify/145_course_bundles.sql
--
-- Full protocol for migration 145 (PAY-011 with upgrade credit, docs/decisions/0355). NOT a
-- migration: run as postgres, after 145 is applied. Seeds its own data and ROLLS BACK. A failed
-- assertion aborts with "PASS-145 FAIL: ...". Every denial is paired with a positive control
-- proving the cell succeeds for the caller or the case that should. The service-role functions
-- are called as postgres (section 0 checks that only service_role may).
--
-- Cast (one course of the bundle each, c1..c4, A2, published, self-paced; a free and a paid
-- lesson each, so course_lesson_states shows the entitlement through the function the app
-- reads):
--   a    buys c1 on its own, then the bundle at the owned-1 price; refunds the bundle
--   n    orders the bundle owning nothing; is granted c2 before paying; then a chargeback
--   r    bought c1 and was refunded (a revoked row does not count); the bundle reopens c1
--   g    holds a grant on c2 and a free-access pass (the pass does not count)
--   w    holds grants on c1 and c2 (owned 2: no offer until the admin adds one)
--   h    a reversal that arrives before the bundle payment (held, then applied)
--   f    owns all four (has_access)
--   o    owns nothing; the "other learner" for reads
--   e    edits the draft course cd (the delete blockers)
--   adm  an admin (the positive control beside every admin refusal)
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

-- Runs p_sql as postgres: 'ok', or 'ERR:<sqlstate>' (the statement is undone on error).
CREATE FUNCTION pg_temp.try(p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RETURN 'ok';
EXCEPTION WHEN OTHERS THEN
  RETURN 'ERR:' || SQLSTATE;
END;
$$;

-- A JSONB result as 'ok' | 'ok:already' | 'ok:held' | the error code.
CREATE FUNCTION pg_temp.r(j JSONB)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT CASE WHEN j->>'ok' = 'true'
              THEN 'ok' || CASE WHEN j->>'already' = 'true' THEN ':already'
                                WHEN j->>'held' = 'true' THEN ':held' ELSE '' END
              ELSE j->>'error' END;
$$;

-- The paid lesson's state for the caller, through the function the app reads.
CREATE FUNCTION pg_temp.st(p_user UUID, p_course UUID[])
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(pg_temp.run_as(p_user, format(
    'SELECT state FROM public.course_lesson_states(%L) WHERE lesson_id = %L', p_course[1], p_course[3])), 'no row');
$$;

-- The four bundle courses' paid-lesson states for the caller, "s1,s2,s3,s4".
CREATE FUNCTION pg_temp.st4(p_user UUID, a UUID[], b UUID[], c UUID[], d UUID[])
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.st(p_user, a) || ',' || pg_temp.st(p_user, b) || ',' || pg_temp.st(p_user, c) || ',' || pg_temp.st(p_user, d);
$$;

CREATE FUNCTION pg_temp.check_eq(p_label TEXT, p_got TEXT, p_want TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE '% -> got % (want %)', p_label, p_got, p_want;
  UPDATE pg_temp.tally SET cells = cells + 1;
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'PASS-145 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- A course with a free and a paid lesson; returns {course, free, paid}.
CREATE FUNCTION pg_temp.course(p_slug TEXT, p_status TEXT, p_format TEXT)
RETURNS UUID[] LANGUAGE plpgsql AS $$
DECLARE c UUID; f UUID; p UUID; v UUID;
BEGIN
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES (p_slug, p_slug, 'A2', p_status, p_format, 's', 'c', true) RETURNING id INTO c;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (c, 1, 'F', 'f', 'anyone') RETURNING id INTO f;
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (f, '[{"id":"t1","kind":"theory","type":"paragraph"}]'::jsonb, 'editor') RETURNING id INTO v;
  UPDATE lessons SET published_version_id = v WHERE id = f;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (c, 2, 'P', 'p', 'entitled') RETURNING id INTO p;
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (p, '[{"id":"t1","kind":"theory","type":"paragraph"}]'::jsonb, 'editor') RETURNING id INTO v;
  UPDATE lessons SET published_version_id = v WHERE id = p;
  RETURN ARRAY[c, f, p];
END;
$$;

-- An order the buyer pays through the real functions: attach the invoice, record the payment.
CREATE FUNCTION pg_temp.pay(p_order UUID, p_invoice TEXT)
RETURNS JSONB LANGUAGE plpgsql AS $$
DECLARE o payment_orders%ROWTYPE;
BEGIN
  PERFORM attach_lava_invoice(p_order, p_invoice);
  SELECT * INTO o FROM payment_orders WHERE id = p_order;
  RETURN record_lava_payment(p_invoice, NULL, o.amount_minor, o.currency);
END;
$$;

DO $$
DECLARE
  a   UUID := gen_random_uuid();
  n   UUID := gen_random_uuid();
  r   UUID := gen_random_uuid();
  g   UUID := gen_random_uuid();
  w   UUID := gen_random_uuid();
  h   UUID := gen_random_uuid();
  f   UUID := gen_random_uuid();
  o   UUID := gen_random_uuid();
  e   UUID := gen_random_uuid();
  adm UUID := gen_random_uuid();
  c1 UUID[]; c2 UUID[]; c3 UUID[]; c4 UUID[]; cx UUID[]; cc UUID[]; cd UUID[];
  b UUID; bi UUID; bn UUID;
  j JSONB; q JSONB;
  oa1 UUID; oab UUID; oab0 UUID; oax UUID; on_ UUID; or1 UUID; orb UUID; ow UUID; oh UUID;
  v TEXT;
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT u, 'authenticated', 'authenticated', tag || '@verify.test'
  FROM (VALUES (a,'v145a'),(n,'v145n'),(r,'v145r'),(g,'v145g'),(w,'v145w'),(h,'v145h'),
               (f,'v145f'),(o,'v145o'),(e,'v145e'),(adm,'v145adm')) x(u, tag);
  UPDATE profiles SET role = 'admin' WHERE id = adm;

  c1 := pg_temp.course('v145-c1', 'published', 'self_paced');
  c2 := pg_temp.course('v145-c2', 'published', 'self_paced');
  c3 := pg_temp.course('v145-c3', 'published', 'self_paced');
  c4 := pg_temp.course('v145-c4', 'published', 'self_paced');
  cx := pg_temp.course('v145-cx', 'published', 'self_paced');   -- not in the bundle
  cc := pg_temp.course('v145-cc', 'published', 'cohort');
  -- The draft for the delete blockers has no lessons, as in 132's verify.
  INSERT INTO courses (slug, title, level, status, format) VALUES ('v145-cd', 'v145-cd', 'A2', 'draft', 'self_paced')
  RETURNING ARRAY[id, NULL, NULL]::UUID[] INTO cd;
  INSERT INTO course_offers (course_id, lava_offer_id, currency, amount_minor)
  SELECT x, 'v145-course', 'EUR', 2000 FROM unnest(ARRAY[c1[1], c2[1], c3[1], c4[1]]) x;
  INSERT INTO course_offers (course_id, lava_offer_id, currency, amount_minor) VALUES (cx[1], 'v145-cx', 'EUR', 2500);

  INSERT INTO course_bundles (slug, title_en, title_ru, active) VALUES ('v145-pkg', 'V145 Package', 'Пакет V145', true) RETURNING id INTO b;
  INSERT INTO course_bundle_items (bundle_id, course_id, position)
  VALUES (b, c1[1], 0), (b, c2[1], 1), (b, c3[1], 2), (b, c4[1], 3);
  INSERT INTO course_bundles (slug, title_en, title_ru) VALUES ('v145-off', 'V145 Off', 'Выкл') RETURNING id INTO bi;  -- inactive
  INSERT INTO course_bundle_items (bundle_id, course_id, position) VALUES (bi, c1[1], 0);
  INSERT INTO bundle_offers (bundle_id, owned_count, lava_offer_id, currency, amount_minor) VALUES
    (b, 0, 'v145-lava-0', 'EUR', 6000), (b, 1, 'v145-lava-1', 'EUR', 4000), (b, 3, 'v145-lava-3', 'EUR', 2000),
    (bi, 0, 'v145-lava-off', 'EUR', 1000);
  INSERT INTO bundle_offers (bundle_id, owned_count, lava_offer_id, currency, amount_minor, active)
  VALUES (b, 1, 'v145-lava-1-old', 'EUR', 4500, false);

  INSERT INTO course_entitlements (user_id, course_id, source, source_ref) VALUES
    (g, c2[1], 'grant', 'admin:v145'),
    (w, c1[1], 'grant', 'admin:v145'), (w, c2[1], 'grant', 'admin:v145'),
    (f, c1[1], 'grant', 'admin:v145'), (f, c2[1], 'grant', 'admin:v145'),
    (f, c3[1], 'grant', 'admin:v145'), (f, c4[1], 'grant', 'admin:v145');
  INSERT INTO access_passes (user_id, claimed_at) VALUES (g, now());
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES (cd[1], e, e);
  INSERT INTO author_seats (user_id, kind, public_name) VALUES (e, 'teacher', 'Verify seat') ON CONFLICT (user_id) DO NOTHING;

  PERFORM pg_temp.check_eq('seed: bundles / items / offers / entitlements / orders on these courses',
    (SELECT count(*) FROM course_bundles WHERE slug LIKE 'v145-%')::text || '/' ||
    (SELECT count(*) FROM course_bundle_items WHERE bundle_id IN (b, bi))::text || '/' ||
    (SELECT count(*) FROM bundle_offers WHERE bundle_id IN (b, bi))::text || '/' ||
    (SELECT count(*) FROM course_entitlements WHERE user_id IN (a, n, r, g, w, h, f, o))::text || '/' ||
    (SELECT count(*) FROM payment_orders WHERE bundle_id IN (b, bi) OR course_id IN (c1[1], c2[1], c3[1], c4[1], cx[1]))::text,
    '2/5/5/7/0');

  -- ── 0. Grants and RLS ──────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('app-role table grants on the new tables (role:table:privilege)',
    (SELECT string_agg(grantee || ':' || table_name || ':' || privilege_type, ',' ORDER BY grantee, table_name, privilege_type)
       FROM information_schema.role_table_grants
      WHERE table_schema = 'public'
        AND table_name IN ('course_bundles', 'course_bundle_items', 'bundle_offers', 'payment_order_courses')
        AND grantee IN ('anon', 'authenticated', 'PUBLIC')),
    'anon:bundle_offers:SELECT,anon:course_bundle_items:SELECT,anon:course_bundles:SELECT,'
    || 'authenticated:bundle_offers:SELECT,authenticated:course_bundle_items:SELECT,authenticated:course_bundles:SELECT,'
    || 'authenticated:payment_order_courses:SELECT');
  PERFORM pg_temp.check_eq('RLS on all four',
    (SELECT string_agg(relrowsecurity::text, ',' ORDER BY relname) FROM pg_class
      WHERE oid IN ('course_bundles'::regclass, 'course_bundle_items'::regclass, 'bundle_offers'::regclass,
                    'payment_order_courses'::regclass)), 'true,true,true,true');
  PERFORM pg_temp.check_eq('service functions anon or authenticated may execute',
    COALESCE((SELECT string_agg(proname, ',') FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace
        AND proname IN ('create_bundle_payment_order', '_bundle_state', 'create_payment_order', 'record_lava_payment',
                        '_apply_lava_reversal', '_course_bundle_items_guard', '_payment_orders_guard')
        AND (has_function_privilege('anon', oid, 'EXECUTE') OR has_function_privilege('authenticated', oid, 'EXECUTE'))), 'none'),
    'none');
  PERFORM pg_temp.check_eq('service functions service_role may execute (positive control; _bundle_state is internal)',
    (SELECT string_agg(proname, ',' ORDER BY proname) FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace
        AND proname IN ('create_bundle_payment_order', '_bundle_state', 'create_payment_order', 'record_lava_payment',
                        '_apply_lava_reversal')
        AND has_function_privilege('service_role', oid, 'EXECUTE')),
    'create_bundle_payment_order,create_payment_order,record_lava_payment');
  PERFORM pg_temp.check_eq('bundle_quote: anon / authenticated may execute',
    (SELECT has_function_privilege('anon', 'public.bundle_quote(text)', 'EXECUTE')::text || '/' ||
            has_function_privilege('authenticated', 'public.bundle_quote(text)', 'EXECUTE')::text), 'true/true');
  PERFORM pg_temp.check_eq('admin bundle functions: anon may not / authenticated may (the check is inside)',
    COALESCE((SELECT string_agg(proname, ',') FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace
        AND proname IN ('admin_bundles_list', 'admin_save_bundle', 'admin_set_bundle_offers', 'admin_sales_list')
        AND has_function_privilege('anon', oid, 'EXECUTE')), 'none') || '/' ||
    (SELECT string_agg(proname, ',' ORDER BY proname) FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace
        AND proname IN ('admin_bundles_list', 'admin_save_bundle', 'admin_set_bundle_offers', 'admin_sales_list')
        AND has_function_privilege('authenticated', oid, 'EXECUTE') AND prosecdef),
    'none/admin_bundles_list,admin_sales_list,admin_save_bundle,admin_set_bundle_offers');
  PERFORM pg_temp.check_eq('a learner calls create_bundle_payment_order',
    pg_temp.run_as(a, format('SELECT public.create_bundle_payment_order(%L, %L, ''EUR'', ''a@verify.test'')::text', a, b)),
    'ERR:42501');

  -- ── 1. Who reads bundles ───────────────────────────────────────────────
  PERFORM pg_temp.check_eq('anon reads: active bundles / their items / their active offers',
    pg_temp.run_as(NULL, 'SELECT count(*)::text FROM public.course_bundles WHERE slug LIKE ''v145-%''') || '/' ||
    pg_temp.run_as(NULL, format('SELECT count(*)::text FROM public.course_bundle_items WHERE bundle_id IN (%L, %L)', b, bi)) || '/' ||
    pg_temp.run_as(NULL, format('SELECT count(*)::text FROM public.bundle_offers WHERE bundle_id IN (%L, %L)', b, bi)),
    '1/4/3');
  PERFORM pg_temp.check_eq('the inactive bundle, its item and its offer exist (positive control)',
    (SELECT count(*) FROM course_bundles WHERE id = bi)::text || '/' ||
    (SELECT count(*) FROM course_bundle_items WHERE bundle_id = bi)::text || '/' ||
    (SELECT count(*) FROM bundle_offers WHERE bundle_id = bi)::text, '1/1/1');
  PERFORM pg_temp.check_eq('a learner writes a bundle, an item, an offer',
    pg_temp.run_as(a, 'INSERT INTO public.course_bundles (slug, title_en, title_ru) VALUES (''v145-x'', ''x'', ''x'') RETURNING id::text') || '/' ||
    pg_temp.run_as(a, format('INSERT INTO public.course_bundle_items (bundle_id, course_id, position) VALUES (%L, %L, 9) RETURNING bundle_id::text', b, cx[1])) || '/' ||
    pg_temp.run_as(a, format('INSERT INTO public.bundle_offers (bundle_id, owned_count, lava_offer_id, currency, amount_minor) VALUES (%L, 2, ''x'', ''EUR'', 1) RETURNING id::text', b)),
    'ERR:42501/ERR:42501/ERR:42501');

  -- ── 2. A cohort course is never in a bundle ────────────────────────────
  PERFORM pg_temp.check_eq('item: a cohort course / a self-paced one (positive control)',
    pg_temp.try(format('INSERT INTO course_bundle_items (bundle_id, course_id, position) VALUES (%L, %L, 1)', bi, cc[1])) || '/' ||
    pg_temp.try(format('INSERT INTO course_bundle_items (bundle_id, course_id, position) VALUES (%L, %L, 1)', bi, cx[1])),
    'ERR:23514/ok');
  DELETE FROM course_bundle_items WHERE bundle_id = bi AND course_id = cx[1];

  -- ── 3. The quote: the credit rule ──────────────────────────────────────
  q := pg_temp.run_as(NULL, 'SELECT public.bundle_quote(''v145-pkg'')::text')::jsonb;
  PERFORM pg_temp.check_eq('anon quote: owned / left / offers',
    (q->>'owned_count') || '/' || (q->'left')::text || '/' || (q->'offers')::text,
    '0/' || to_jsonb(ARRAY[c1[1], c2[1], c3[1], c4[1]])::text || '/[{"currency": "EUR", "amount_minor": 6000}]');
  q := pg_temp.run_as(g, 'SELECT public.bundle_quote(''v145-pkg'')::text')::jsonb;
  PERFORM pg_temp.check_eq('g (a grant on c2 and a pass): the grant counts, the pass does not',
    (q->>'owned_count') || '/' || (q->'left')::text || '/' || (q->'offers')::text,
    '1/' || to_jsonb(ARRAY[c1[1], c3[1], c4[1]])::text || '/[{"currency": "EUR", "amount_minor": 4000}]');
  PERFORM pg_temp.check_eq('quote: an inactive bundle / an unknown slug',
    pg_temp.r(pg_temp.run_as(o, 'SELECT public.bundle_quote(''v145-off'')::text')::jsonb) || '/' ||
    pg_temp.r(pg_temp.run_as(o, 'SELECT public.bundle_quote(''v145-none'')::text')::jsonb),
    'bundle_unavailable/bundle_not_found');

  -- ── 4. The single-course path, unchanged: a buys c1 on its own ─────────
  j := create_payment_order(a, c1[1], 'EUR', 'a@verify.test');
  oa1 := (j->>'order_id')::UUID;
  PERFORM pg_temp.check_eq('a buys c1: order / payment / c1 paid lesson',
    pg_temp.r(j) || '/' || pg_temp.r(pg_temp.pay(oa1, 'v145-inv-a1')) || '/' || pg_temp.st(a, c1), 'ok/ok/open');

  q := pg_temp.run_as(a, 'SELECT public.bundle_quote(''v145-pkg'')::text')::jsonb;
  PERFORM pg_temp.check_eq('a''s quote: owned 1, the owned-1 price',
    (q->>'owned_count') || '/' || (q->'offers')::text, '1/[{"currency": "EUR", "amount_minor": 4000}]');

  -- ── 5. A bundle order: the price for the owned count, the courses left ─
  j := create_bundle_payment_order(a, b, 'EUR', 'A@Verify.test ');
  oab0 := (j->>'order_id')::UUID;
  PERFORM pg_temp.check_eq('a orders the bundle: result / amount / lava offer / courses',
    pg_temp.r(j) || '/' || (j->>'amount_minor') || '/' || (j->>'lava_offer_id') || '/' || (j->'courses')::text,
    'ok/4000/v145-lava-1/' || to_jsonb(ARRAY[c2[1], c3[1], c4[1]])::text);
  j := create_bundle_payment_order(a, b, 'EUR', 'a@verify.test');
  oab := (j->>'order_id')::UUID;
  PERFORM pg_temp.check_eq('a second order before lava: the first created one is cancelled / the new one made',
    (SELECT status FROM payment_orders WHERE id = oab0) || '/' || pg_temp.r(j), 'cancelled/ok');
  PERFORM pg_temp.check_eq('the order row: product columns / email / listed courses',
    (SELECT (course_id IS NULL AND offer_id IS NULL AND bundle_id = b AND bundle_offer_id IS NOT NULL)::text
       || '/' || receipt_email FROM payment_orders WHERE id = oab) || '/' ||
    (SELECT count(*) FROM payment_order_courses WHERE order_id = oab)::text,
    'true/a@verify.test/3');
  PERFORM attach_lava_invoice(oab, 'v145-inv-ab');
  PERFORM pg_temp.check_eq('a third order while one is pending at lava',
    (SELECT pg_temp.r(x) || ':' || ((x->>'order_id')::UUID = oab)::text
       FROM (SELECT create_bundle_payment_order(a, b, 'EUR', 'a@verify.test') AS x) s), 'order_pending:true');
  PERFORM pg_temp.check_eq('a course order for c3 while the bundle order lists it / for cx (positive control)',
    pg_temp.r(create_payment_order(a, c3[1], 'EUR', 'a@verify.test')) || '/' ||
    pg_temp.r(create_payment_order(a, cx[1], 'EUR', 'a@verify.test')), 'other_order_pending/ok');
  oax := (SELECT id FROM payment_orders WHERE user_id = a AND course_id = cx[1]);
  PERFORM attach_lava_invoice(oax, 'v145-inv-ax');

  -- The buyer reads their order's courses; another learner does not; nobody writes them.
  PERFORM pg_temp.check_eq('payment_order_courses: a / o / anon read a''s',
    pg_temp.run_as(a, format('SELECT count(*)::text FROM public.payment_order_courses WHERE order_id = %L', oab)) || '/' ||
    pg_temp.run_as(o, format('SELECT count(*)::text FROM public.payment_order_courses WHERE order_id = %L', oab)) || '/' ||
    pg_temp.run_as(NULL, format('SELECT count(*)::text FROM public.payment_order_courses WHERE order_id = %L', oab)),
    '3/0/ERR:42501');
  PERFORM pg_temp.check_eq('a adds a course to their own order',
    pg_temp.run_as(a, format('INSERT INTO public.payment_order_courses (order_id, course_id) VALUES (%L, %L) RETURNING course_id::text', oab, c1[1])),
    'ERR:42501');

  -- ── 6. The bundle payment opens what a does not own ────────────────────
  -- A call that writes is its own statement: a check's subqueries read the snapshot its
  -- statement started with, so they would not see the call's writes.
  v := pg_temp.r(record_lava_payment('v145-inv-ab', NULL, 3999, 'EUR'));
  PERFORM pg_temp.check_eq('a wrong amount changes nothing',
    v || '/' ||
    (SELECT status FROM payment_orders WHERE id = oab) || '/' || pg_temp.st4(a, c1, c2, c3, c4),
    'amount_mismatch/pending/open,needs_entitlement,needs_entitlement,needs_entitlement');
  j := record_lava_payment('v145-inv-ab', 'v145-ctr-ab', 4000, 'EUR');
  PERFORM pg_temp.check_eq('a pays the bundle: result / opened / paid lessons',
    pg_temp.r(j) || '/' || (j->>'opened') || '/' || pg_temp.st4(a, c1, c2, c3, c4), 'ok/3/open,open,open,open');
  PERFORM pg_temp.check_eq('c1 keeps its own purchase; c2..c4 are the bundle''s',
    ((SELECT source_ref FROM course_entitlements WHERE user_id = a AND course_id = c1[1]) = oa1::text)::text
    || '/' || (SELECT count(*) FROM course_entitlements WHERE user_id = a AND source = 'purchase' AND source_ref = oab::text)::text,
    'true/3');
  v := pg_temp.r(record_lava_payment('v145-inv-ab', NULL, 4000, 'EUR'));
  PERFORM pg_temp.check_eq('the same payment again changes nothing',
    v || '/' ||
    (SELECT count(*) FROM course_entitlements WHERE user_id = a)::text, 'ok:already/4');
  PERFORM pg_temp.check_eq('a owns all four: quote left / a new order',
    (pg_temp.run_as(a, 'SELECT public.bundle_quote(''v145-pkg'')::text')::jsonb->'left')::text || '/' ||
    pg_temp.r(create_bundle_payment_order(a, b, 'EUR', 'a@verify.test')), '[]/has_access');
  PERFORM pg_temp.check_eq('f (four grants) orders the bundle',
    pg_temp.r(create_bundle_payment_order(f, b, 'EUR', 'f@verify.test')), 'has_access');

  -- ── 7. The bundle's refund closes only the bundle's courses ────────────
  v := pg_temp.r(record_lava_reversal('v145-inv-ab', 'refund_full', 4000));
  PERFORM pg_temp.check_eq('a''s bundle is refunded in full: status / paid lessons',
    v || '/' ||
    (SELECT status FROM payment_orders WHERE id = oab) || '/' || pg_temp.st4(a, c1, c2, c3, c4),
    'ok/refunded/open,needs_entitlement,needs_entitlement,needs_entitlement');
  PERFORM pg_temp.check_eq('a''s c1 purchase row is untouched (positive control)',
    (SELECT (source = 'purchase' AND source_ref = oa1::text AND revoked_at IS NULL)::text
       FROM course_entitlements WHERE user_id = a AND course_id = c1[1]), 'true');

  -- ── 8. A course granted between the order and the payment ──────────────
  j := create_bundle_payment_order(n, b, 'EUR', 'n@verify.test');
  on_ := (j->>'order_id')::UUID;
  PERFORM pg_temp.check_eq('n owns nothing: amount / courses',
    (j->>'amount_minor') || '/' || jsonb_array_length(j->'courses')::text, '6000/4');
  INSERT INTO course_entitlements (user_id, course_id, source, source_ref) VALUES (n, c2[1], 'grant', 'admin:v145-late');
  j := pg_temp.pay(on_, 'v145-inv-n');
  PERFORM pg_temp.check_eq('n pays: opened / the grant row kept / paid lessons',
    (j->>'opened') || '/' ||
    (SELECT source || ':' || source_ref FROM course_entitlements WHERE user_id = n AND course_id = c2[1]) || '/' ||
    pg_temp.st4(n, c1, c2, c3, c4), '3/grant:admin:v145-late/open,open,open,open');
  v := pg_temp.r(record_lava_reversal('v145-ctr-none', 'chargeback', 6000));
  v := v || '/' || pg_temp.r(record_lava_reversal('v145-inv-n', 'chargeback', 6000));
  PERFORM pg_temp.check_eq('a chargeback on n''s bundle: status / paid lessons (the grant stays open)',
    v || '/' ||
    (SELECT status FROM payment_orders WHERE id = on_) || '/' || pg_temp.st4(n, c1, c2, c3, c4),
    'unknown_order/ok/charged_back/needs_entitlement,open,needs_entitlement,needs_entitlement');

  -- ── 9. A refunded course is not owned; the bundle reopens it ───────────
  j := create_payment_order(r, c1[1], 'EUR', 'r@verify.test');
  or1 := (j->>'order_id')::UUID;
  PERFORM pg_temp.pay(or1, 'v145-inv-r1');
  PERFORM record_lava_reversal('v145-inv-r1', 'refund_full', 2000);
  q := pg_temp.run_as(r, 'SELECT public.bundle_quote(''v145-pkg'')::text')::jsonb;
  PERFORM pg_temp.check_eq('r after the refund: c1 state / owned count',
    pg_temp.st(r, c1) || '/' || (q->>'owned_count'), 'needs_entitlement/0');
  j := create_bundle_payment_order(r, b, 'EUR', 'r@verify.test');
  orb := (j->>'order_id')::UUID;
  j := pg_temp.pay(orb, 'v145-inv-rb');
  PERFORM pg_temp.check_eq('r pays the bundle: opened / c1 is now the bundle''s / paid lessons',
    (j->>'opened') || '/' ||
    (SELECT (source_ref = orb::text AND revoked_at IS NULL)::text FROM course_entitlements WHERE user_id = r AND course_id = c1[1]) || '/' ||
    pg_temp.st4(r, c1, c2, c3, c4), '4/true/open,open,open,open');
  v := pg_temp.r(record_lava_reversal('v145-inv-rb', 'refund_partial', 1000));
  PERFORM pg_temp.check_eq('a partial refund keeps access',
    v || '/' ||
    (SELECT status || ':' || reversed_minor FROM payment_orders WHERE id = orb) || '/' || pg_temp.st4(r, c1, c2, c3, c4),
    'ok/partially_refunded:1000/open,open,open,open');

  -- ── 10. No offer for the owned count, then the admin adds one ──────────
  PERFORM pg_temp.check_eq('w (owns 2, no owned-2 offer) orders',
    pg_temp.r(create_bundle_payment_order(w, b, 'EUR', 'w@verify.test')), 'no_offer');
  PERFORM pg_temp.check_eq('a learner sets a bundle offer / the admin does (positive control)',
    pg_temp.run_as(a, format('SELECT public.admin_set_bundle_offers(%L, 2, ''v145-lava-2'', 3000, NULL)::text', b)) || '/' ||
    pg_temp.r(pg_temp.run_as(adm, format('SELECT public.admin_set_bundle_offers(%L, 2, ''v145-lava-2'', 3000, NULL)::text', b))::jsonb),
    'ERR:42501/ok');
  j := create_bundle_payment_order(w, b, 'EUR', 'w@verify.test');
  ow := (j->>'order_id')::UUID;
  PERFORM pg_temp.check_eq('w orders again: result / amount / courses',
    pg_temp.r(j) || '/' || (j->>'amount_minor') || '/' || (j->'courses')::text,
    'ok/3000/' || to_jsonb(ARRAY[c3[1], c4[1]])::text);
  PERFORM pg_temp.check_eq('USD has no offer for w',
    pg_temp.r(create_bundle_payment_order(w, b, 'USD', 'w@verify.test')), 'no_offer');

  -- ── 11. An unavailable bundle ──────────────────────────────────────────
  UPDATE courses SET status = 'draft' WHERE id = c4[1];
  PERFORM pg_temp.check_eq('a bundle course unpublished: o''s order / quote',
    pg_temp.r(create_bundle_payment_order(o, b, 'EUR', 'o@verify.test')) || '/' ||
    pg_temp.r(pg_temp.run_as(o, 'SELECT public.bundle_quote(''v145-pkg'')::text')::jsonb), 'bundle_unavailable/bundle_unavailable');
  UPDATE courses SET status = 'published' WHERE id = c4[1];
  PERFORM pg_temp.check_eq('republished: o''s order (positive control) / the inactive bundle / an unknown id',
    pg_temp.r(create_bundle_payment_order(o, b, 'EUR', 'o@verify.test')) || '/' ||
    pg_temp.r(create_bundle_payment_order(o, bi, 'EUR', 'o@verify.test')) || '/' ||
    pg_temp.r(create_bundle_payment_order(o, gen_random_uuid(), 'EUR', 'o@verify.test')),
    'ok/bundle_unavailable/bundle_not_found');
  PERFORM pg_temp.check_eq('bad input: currency / email / deleted-or-unknown user',
    pg_temp.r(create_bundle_payment_order(o, b, 'RUB', 'o@verify.test')) || '/' ||
    pg_temp.r(create_bundle_payment_order(o, b, 'EUR', 'not-an-email')) || '/' ||
    pg_temp.r(create_bundle_payment_order(gen_random_uuid(), b, 'EUR', 'o@verify.test')),
    'invalid_currency/invalid_email/user_not_found');

  -- ── 12. A reversal before the payment is held, then applied ────────────
  j := create_bundle_payment_order(h, b, 'EUR', 'h@verify.test');
  oh := (j->>'order_id')::UUID;
  PERFORM attach_lava_invoice(oh, 'v145-inv-h');
  PERFORM pg_temp.check_eq('h''s refund arrives first',
    pg_temp.r(record_lava_reversal('v145-inv-h', 'refund_full', 6000)), 'ok:held');
  j := record_lava_payment('v145-inv-h', NULL, 6000, 'EUR');
  PERFORM pg_temp.check_eq('h''s payment: status / held applied / rows written then revoked / paid lessons',
    (j->>'status') || '/' || (j->>'held_applied') || '/' ||
    (SELECT count(*) FROM course_entitlements WHERE user_id = h AND source_ref = oh::text)::text || ':' ||
    (SELECT count(*) FROM course_entitlements WHERE user_id = h AND revoked_at IS NULL)::text || '/' ||
    pg_temp.st4(h, c1, c2, c3, c4),
    'refunded/true/4:0/needs_entitlement,needs_entitlement,needs_entitlement,needs_entitlement');

  -- ── 13. The order row is frozen and sells one thing ────────────────────
  PERFORM pg_temp.check_eq('change a bundle order''s bundle / its course columns',
    pg_temp.try(format('UPDATE payment_orders SET bundle_id = %L WHERE id = %L', bi, oab)) || '/' ||
    pg_temp.try(format('UPDATE payment_orders SET bundle_offer_id = NULL WHERE id = %L', oab)),
    'ERR:23514/ERR:23514');
  PERFORM pg_temp.check_eq('an order with a course and a bundle / with neither / a course only (positive control)',
    pg_temp.try(format('INSERT INTO payment_orders (user_id, course_id, offer_id, bundle_id, bundle_offer_id, currency, amount_minor) '
      'SELECT %L, %L, (SELECT id FROM course_offers WHERE course_id = %L), %L, (SELECT id FROM bundle_offers WHERE bundle_id = %L AND owned_count = 0), ''EUR'', 1',
      o, cx[1], cx[1], b, b)) || '/' ||
    pg_temp.try(format('INSERT INTO payment_orders (user_id, currency, amount_minor) VALUES (%L, ''EUR'', 1)', o)) || '/' ||
    pg_temp.try(format('INSERT INTO payment_orders (user_id, course_id, offer_id, currency, amount_minor, status) '
      'SELECT %L, %L, id, ''EUR'', 1, ''cancelled'' FROM course_offers WHERE course_id = %L', o, cx[1], cx[1])),
    'ERR:23514/ERR:23514/ok');
  PERFORM pg_temp.check_eq('a second pending order for one user and bundle (bypassing the function)',
    pg_temp.try(format('INSERT INTO payment_orders (user_id, bundle_id, bundle_offer_id, currency, amount_minor, status) '
      'SELECT %L, %L, id, ''EUR'', 1, ''pending'' FROM bundle_offers WHERE bundle_id = %L AND owned_count = 0 AND active', o, b, b)) || '/' ||
    pg_temp.try(format('UPDATE payment_orders SET lava_invoice_id = ''v145-inv-o'', status = ''pending'' WHERE user_id = %L AND bundle_id = %L AND status = ''created''', o, b)),
    'ok/ERR:23505');

  -- ── 14. Delete blockers: a course in a bundle, a course on a bundle order ─
  PERFORM pg_temp.check_eq('control: the bare draft has no blocker',
    pg_temp.run_as(e, format('SELECT (public.course_delete_blockers(%L)->''blockers'')::text', cd[1])), '[]');
  INSERT INTO course_bundle_items (bundle_id, course_id, position) VALUES (bi, cd[1], 1);
  PERFORM pg_temp.check_eq('in a bundle: blockers / delete_course',
    pg_temp.run_as(e, format('SELECT (public.course_delete_blockers(%L)->''blockers'')::text', cd[1])) || '/' ||
    pg_temp.run_as(e, format('SELECT (public.delete_course(%L, ''v145-cd'')->>''error'')', cd[1])),
    '["bundles"]/not_deletable');
  DELETE FROM course_bundle_items WHERE bundle_id = bi AND course_id = cd[1];
  INSERT INTO payment_order_courses (order_id, course_id) VALUES (oh, cd[1]);
  PERFORM pg_temp.check_eq('listed on a bundle order: blockers',
    pg_temp.run_as(e, format('SELECT (public.course_delete_blockers(%L)->''blockers'')::text', cd[1])), '["orders"]');
  DELETE FROM payment_order_courses WHERE order_id = oh AND course_id = cd[1];
  PERFORM pg_temp.check_eq('neither: delete_course (positive control)',
    pg_temp.run_as(e, format('SELECT (public.delete_course(%L, ''v145-cd'')->>''ok'')', cd[1])), 'true');

  -- ── 15. The admin functions ────────────────────────────────────────────
  PERFORM pg_temp.check_eq('a learner lists / saves bundles',
    pg_temp.run_as(a, 'SELECT public.admin_bundles_list()::text') || '/' ||
    pg_temp.run_as(a, format('SELECT public.admin_save_bundle(''v145-new'', ''N'', ''Н'', ARRAY[%L]::uuid[], true)::text', cx[1])),
    'ERR:42501/ERR:42501');
  j := pg_temp.run_as(adm, format('SELECT public.admin_save_bundle(''v145-new'', '' New '', ''Новый'', ARRAY[%L, %L]::uuid[], false)::text', cx[1], c1[1]))::jsonb;
  bn := (j->>'bundle_id')::UUID;
  PERFORM pg_temp.check_eq('the admin saves a bundle: result / title / active / courses in order',
    pg_temp.r(j) || '/' || (SELECT title_en || ':' || active FROM course_bundles WHERE id = bn) || '/' ||
    (SELECT string_agg(course_id::text, ',' ORDER BY position) FROM course_bundle_items WHERE bundle_id = bn),
    'ok/New:false/' || cx[1]::text || ',' || c1[1]::text);
  j := pg_temp.run_as(adm, format('SELECT public.admin_save_bundle(''v145-new'', ''New'', ''Новый'', ARRAY[%L, %L, %L]::uuid[], true)::text', c2[1], cx[1], c3[1]))::jsonb;
  PERFORM pg_temp.check_eq('saved again: same id / the list replaced / active',
    ((j->>'bundle_id')::UUID = bn)::text || '/' ||
    (SELECT string_agg(course_id::text, ',' ORDER BY position) FROM course_bundle_items WHERE bundle_id = bn) || '/' ||
    (SELECT active::text FROM course_bundles WHERE id = bn),
    'true/' || c2[1]::text || ',' || cx[1]::text || ',' || c3[1]::text || '/true');
  PERFORM pg_temp.check_eq('save refusals: slug / title / no courses / duplicate / unknown / cohort',
    pg_temp.r(pg_temp.run_as(adm, format('SELECT public.admin_save_bundle(''Bad Slug'', ''N'', ''Н'', ARRAY[%L]::uuid[], true)::text', cx[1]))::jsonb) || '/' ||
    pg_temp.r(pg_temp.run_as(adm, format('SELECT public.admin_save_bundle(''v145-new'', '' '', ''Н'', ARRAY[%L]::uuid[], true)::text', cx[1]))::jsonb) || '/' ||
    pg_temp.r(pg_temp.run_as(adm, 'SELECT public.admin_save_bundle(''v145-new'', ''N'', ''Н'', ARRAY[]::uuid[], true)::text')::jsonb) || '/' ||
    pg_temp.r(pg_temp.run_as(adm, format('SELECT public.admin_save_bundle(''v145-new'', ''N'', ''Н'', ARRAY[%L, %L]::uuid[], true)::text', cx[1], cx[1]))::jsonb) || '/' ||
    pg_temp.r(pg_temp.run_as(adm, format('SELECT public.admin_save_bundle(''v145-new'', ''N'', ''Н'', ARRAY[%L]::uuid[], true)::text', gen_random_uuid()))::jsonb) || '/' ||
    pg_temp.r(pg_temp.run_as(adm, format('SELECT public.admin_save_bundle(''v145-new'', ''N'', ''Н'', ARRAY[%L]::uuid[], true)::text', cc[1]))::jsonb),
    'invalid_slug/invalid_title/no_courses/duplicate_course/not_found/cohort_course');
  PERFORM pg_temp.check_eq('the refusals left the bundle as it was',
    (SELECT count(*) FROM course_bundle_items WHERE bundle_id = bn)::text || '/' ||
    (SELECT title_en FROM course_bundles WHERE id = bn), '3/New');

  PERFORM pg_temp.check_eq('offers: owned count = item count / negative / unknown bundle / bad id / bad price',
    pg_temp.r(pg_temp.run_as(adm, format('SELECT public.admin_set_bundle_offers(%L, 3, ''v145-l'', 100, NULL)::text', bn))::jsonb) || '/' ||
    pg_temp.r(pg_temp.run_as(adm, format('SELECT public.admin_set_bundle_offers(%L, -1, ''v145-l'', 100, NULL)::text', bn))::jsonb) || '/' ||
    pg_temp.r(pg_temp.run_as(adm, format('SELECT public.admin_set_bundle_offers(%L, 0, ''v145-l'', 100, NULL)::text', gen_random_uuid()))::jsonb) || '/' ||
    pg_temp.r(pg_temp.run_as(adm, format('SELECT public.admin_set_bundle_offers(%L, 0, ''has space'', 100, NULL)::text', bn))::jsonb) || '/' ||
    pg_temp.r(pg_temp.run_as(adm, format('SELECT public.admin_set_bundle_offers(%L, 0, ''v145-l'', 0, NULL)::text', bn))::jsonb),
    'invalid_owned_count/invalid_owned_count/not_found/invalid_offer_id/invalid_price');
  v :=            (pg_temp.run_as(adm, format('SELECT public.admin_set_bundle_offers(%L, 2, ''v145-l'', 2000, 2200)::text', bn))::jsonb->>'changed');
  v := v || '/' || (pg_temp.run_as(adm, format('SELECT public.admin_set_bundle_offers(%L, 2, ''v145-l'', 2000, 2200)::text', bn))::jsonb->>'changed');
  v := v || '/' || (pg_temp.run_as(adm, format('SELECT public.admin_set_bundle_offers(%L, 2, ''v145-l'', 1900, 2200)::text', bn))::jsonb->>'changed');
  v := v || '/' || (SELECT count(*) FILTER (WHERE active)::text || ':' || count(*)::text FROM bundle_offers WHERE bundle_id = bn);
  v := v || '/' || (pg_temp.run_as(adm, format('SELECT public.admin_set_bundle_offers(%L, 2, NULL, NULL, NULL)::text', bn))::jsonb->>'changed');
  v := v || '/' || (SELECT count(*) FILTER (WHERE active)::text FROM bundle_offers WHERE bundle_id = bn);
  PERFORM pg_temp.check_eq('offers: set both / the same again / a new EUR price / active:all / off sale / active', v,
    '2/0/2/2:3/2/0');
  j := pg_temp.run_as(adm, 'SELECT public.admin_bundles_list()::text')::jsonb;
  PERFORM pg_temp.check_eq('the list: v145-pkg''s courses / its active offers by owned count',
    (SELECT jsonb_array_length(x->'courses')::text || '/' ||
            (SELECT string_agg((y->>'owned_count') || (y->>'currency') || (y->>'amount_minor'), ',') FROM jsonb_array_elements(x->'offers') y)
       FROM jsonb_array_elements(j) x WHERE x->>'slug' = 'v145-pkg'),
    '4/0EUR6000,1EUR4000,2EUR3000,3EUR2000');

  j := pg_temp.run_as(adm, format('SELECT jsonb_agg(jsonb_build_object(''id'', id, ''t'', course_title, ''s'', course_slug))::text '
       'FROM public.admin_sales_list(NULL, NULL, NULL, ''a@verify.test'', 100)'))::jsonb;
  PERFORM pg_temp.check_eq('sales list: the bundle order''s title and slug / the course order''s (positive control)',
    (SELECT (x->>'t') || ':' || COALESCE(x->>'s', 'null') FROM jsonb_array_elements(j) x WHERE (x->>'id')::UUID = oab) || '/' ||
    (SELECT (x->>'t') || ':' || (x->>'s') FROM jsonb_array_elements(j) x WHERE (x->>'id')::UUID = oa1),
    'Package: V145 Package:null/v145-c1:v145-c1');

  -- ── 16. Account deletion keeps the bundle order for the accounts ───────
  PERFORM pg_temp.check_eq('a deletes the account',
    pg_temp.run_as(a, 'SELECT (public.delete_my_account())->>''ok'''), 'true');
  PERFORM pg_temp.check_eq('a''s bundle order: buyer / email / amount / listed courses kept; entitlements gone',
    (SELECT (user_id IS NULL)::text || '/' || (receipt_email IS NULL)::text || '/' || amount_minor || currency
       FROM payment_orders WHERE id = oab) || '/' ||
    (SELECT count(*) FROM payment_order_courses WHERE order_id = oab)::text || '/' ||
    (SELECT count(*) FROM course_entitlements WHERE user_id = a)::text,
    'true/true/4000EUR/3/0');
  PERFORM pg_temp.check_eq('n''s rows are untouched by a''s deletion (positive control)',
    (SELECT count(*) FROM course_entitlements WHERE user_id = n)::text || '/' ||
    (SELECT (user_id = n)::text FROM payment_orders WHERE id = on_), '4/true');

  RAISE NOTICE 'PASS-145: % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

-- `supabase db query` does not relay NOTICEs: the PASS line again as a row, reached only
-- when every cell above passed (a failed cell raises and aborts the script).
SELECT 'PASS-145: ' || cells || ' cells' AS result FROM pg_temp.tally;

ROLLBACK;
