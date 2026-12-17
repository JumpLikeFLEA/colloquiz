-- ============================================================
-- supabase/verify/131_lava_payments.sql
--
-- Full protocol for migration 131 (PAY-004, docs/decisions/0315). NOT a
-- migration: run as postgres, after 131 is applied. Seeds its own data and
-- ROLLS BACK. A failed assertion aborts with "PASS-131 FAIL: ...". Every
-- denial is paired with a positive control proving the cell succeeds for the
-- caller who should. The service-role functions are called as postgres (the
-- webhook route's service role is the only role granted EXECUTE; section 0
-- checks that).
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

-- A JSONB result as 'ok' | 'ok:already' | 'ok:held' | the error code.
CREATE FUNCTION pg_temp.r(j JSONB)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT CASE WHEN j->>'ok' = 'true'
              THEN 'ok' || CASE WHEN j->>'already' = 'true' THEN ':already'
                                WHEN j->>'held' = 'true' THEN ':held' ELSE '' END
              ELSE j->>'error' END;
$$;

-- The lesson's state for the caller, through the function the app reads.
CREATE FUNCTION pg_temp.st(p_user UUID, p_course UUID, p_lesson UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(pg_temp.run_as(p_user, format(
    'SELECT state FROM public.course_lesson_states(%L) WHERE lesson_id = %L', p_course, p_lesson)), 'no row');
$$;

CREATE FUNCTION pg_temp.check_eq(p_label TEXT, p_got TEXT, p_want TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE '% -> got % (want %)', p_label, p_got, p_want;
  UPDATE pg_temp.tally SET cells = cells + 1;
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'PASS-131 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- A published self-paced course with a free and a paid lesson; returns {course, free, paid}.
CREATE FUNCTION pg_temp.course(p_slug TEXT)
RETURNS UUID[] LANGUAGE plpgsql AS $$
DECLARE c UUID; f UUID; p UUID; v UUID;
BEGIN
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES (p_slug, p_slug, 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO c;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (c, 1, 'F', 'f', 'anyone') RETURNING id INTO f;
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (f, '[{"id":"t1","kind":"theory","type":"paragraph"}]'::jsonb, 'editor') RETURNING id INTO v;
  UPDATE lessons SET published_version_id = v WHERE id = f;
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level) VALUES (c, 2, 'P', 'p', 'entitled') RETURNING id INTO p;
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (p, '[{"id":"t1","kind":"theory","type":"paragraph"}]'::jsonb, 'editor') RETURNING id INTO v;
  UPDATE lessons SET published_version_id = v WHERE id = p;
  RETURN ARRAY[c, f, p];
END;
$$;

DO $$
DECLARE
  b   UUID := gen_random_uuid();  -- buyer: pays, is refunded, buys again, deletes the account
  o   UUID := gen_random_uuid();  -- another learner: the mismatched payment, the "other buyer" control
  tg  UUID := gen_random_uuid();  -- holds a teacher grant that a purchase turns into the purchase
  t   UUID := gen_random_uuid();  -- the teacher
  r   UUID := gen_random_uuid();  -- refund before payment
  ph  UUID := gen_random_uuid();  -- free-access pass holder who buys
  ca UUID[]; cb UUID[];
  j JSONB; ob UUID; ob2 UUID; oo UUID; oo2 UUID; ot UUID; orr UUID; op UUID;
  v_before TEXT; v_paid_at TIMESTAMPTZ; v_created TIMESTAMPTZ;
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT u, 'authenticated', 'authenticated', tag || '-' || u || '@verify.test'
  FROM (VALUES (b,'b'),(o,'o'),(tg,'tg'),(t,'t'),(r,'r'),(ph,'ph')) x(u, tag);

  ca := pg_temp.course('v131-a');
  cb := pg_temp.course('v131-b');
  INSERT INTO course_offers (course_id, lava_offer_id, currency, amount_minor) VALUES (ca[1], 'offer-usd', 'USD', 500);
  INSERT INTO course_offers (course_id, lava_offer_id, currency, amount_minor, active) VALUES (ca[1], 'offer-eur-old', 'EUR', 450, false);
  INSERT INTO course_offers (course_id, lava_offer_id, currency, amount_minor) VALUES (cb[1], 'offer-b-usd', 'USD', 700);
  -- The teacher edits both courses and is linked to b and tg; b holds a teacher grant on course B.
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES (ca[1], t, t), (cb[1], t, t);
  INSERT INTO author_seats (user_id, kind, public_name) VALUES (t, 'teacher', 'Verify seat') ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO teacher_student_links (teacher_id, student_id, source) VALUES (t, b, 'join_link'), (t, tg, 'join_link');
  INSERT INTO course_entitlements (user_id, course_id, source, source_ref) VALUES (b, cb[1], 'grant', 'teacher:' || t);
  INSERT INTO access_passes (user_id, claimed_at) VALUES (ph, now());

  PERFORM pg_temp.check_eq('seed: offers / entitlements / orders / events for these users',
    (SELECT count(*) FROM course_offers WHERE course_id IN (ca[1], cb[1]))::text
    || '/' || (SELECT count(*) FROM course_entitlements WHERE user_id IN (b, o, tg, r, ph))::text
    || '/' || (SELECT count(*) FROM payment_orders WHERE course_id IN (ca[1], cb[1]))::text
    || '/' || (SELECT count(*) FROM payment_events WHERE dedupe_key LIKE 'v131-%')::text, '3/1/0/0');

  -- ── 0. Grants ───────────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('app-role table grants (role:table:privilege)',
    (SELECT string_agg(grantee || ':' || table_name || ':' || privilege_type, ',' ORDER BY grantee, table_name, privilege_type)
       FROM information_schema.role_table_grants
      WHERE table_schema = 'public' AND table_name IN ('course_offers', 'payment_orders', 'payment_events')
        AND grantee IN ('anon', 'authenticated', 'PUBLIC')),
    'anon:course_offers:SELECT,authenticated:course_offers:SELECT,authenticated:payment_orders:SELECT');
  PERFORM pg_temp.check_eq('RLS on all three',
    (SELECT string_agg(relrowsecurity::text, ',' ORDER BY relname) FROM pg_class
      WHERE oid IN ('course_offers'::regclass, 'payment_orders'::regclass, 'payment_events'::regclass)), 'true,true,true');
  PERFORM pg_temp.check_eq('payment functions anon or authenticated may execute',
    COALESCE((SELECT string_agg(proname, ',') FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace
        AND proname IN ('create_payment_order', 'attach_lava_invoice', 'record_lava_payment', 'record_lava_reversal',
                        'close_payment_order', '_apply_lava_reversal', '_payment_orders_guard')
        AND (has_function_privilege('anon', oid, 'EXECUTE') OR has_function_privilege('authenticated', oid, 'EXECUTE'))), 'none'),
    'none');
  PERFORM pg_temp.check_eq('payment functions service_role may execute (positive control)',
    (SELECT string_agg(proname, ',' ORDER BY proname) FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace
        AND proname IN ('create_payment_order', 'attach_lava_invoice', 'record_lava_payment', 'record_lava_reversal',
                        'close_payment_order', '_apply_lava_reversal')
        AND has_function_privilege('service_role', oid, 'EXECUTE')),
    'attach_lava_invoice,close_payment_order,create_payment_order,record_lava_payment,record_lava_reversal');
  PERFORM pg_temp.check_eq('a learner calls record_lava_payment',
    pg_temp.run_as(b, 'SELECT public.record_lava_payment(''x'', NULL, 500, ''USD'')::text'), 'ERR:42501');

  -- ── 1. Offers: who reads ───────────────────────────────────────────────
  PERFORM pg_temp.check_eq('anon / learner read the course''s active offers only',
    pg_temp.run_as(NULL, format('SELECT count(*)::text FROM public.course_offers WHERE course_id = %L', ca[1])) || '/' ||
    pg_temp.run_as(b, format('SELECT count(*)::text FROM public.course_offers WHERE course_id = %L', ca[1])), '1/1');
  PERFORM pg_temp.check_eq('...and postgres sees both (the inactive one exists)',
    (SELECT count(*)::text FROM course_offers WHERE course_id = ca[1]), '2');

  -- ── 2. create_payment_order ────────────────────────────────────────────
  PERFORM pg_temp.check_eq('no active EUR offer', pg_temp.r(create_payment_order(b, ca[1], 'EUR', 'b@verify.test')), 'no_offer');
  PERFORM pg_temp.check_eq('RUB is not a currency', pg_temp.r(create_payment_order(b, ca[1], 'RUB', 'b@verify.test')), 'invalid_currency');
  PERFORM pg_temp.check_eq('blank email', pg_temp.r(create_payment_order(b, ca[1], 'USD', '  ')), 'invalid_email');
  PERFORM pg_temp.check_eq('unknown user', pg_temp.r(create_payment_order(gen_random_uuid(), ca[1], 'USD', 'x@verify.test')), 'user_not_found');
  PERFORM pg_temp.check_eq('already entitled (teacher grant on B)', pg_temp.r(create_payment_order(b, cb[1], 'USD', 'b@verify.test')), 'has_access');
  j := create_payment_order(b, ca[1], 'USD', ' B@Verify.test ');
  ob := (j->>'order_id')::uuid;
  PERFORM pg_temp.check_eq('b orders course A in USD (positive control): result / price / stored email',
    pg_temp.r(j) || '/' || (j->>'amount_minor') || (j->>'currency') || '/' || (SELECT receipt_email FROM payment_orders WHERE id = ob),
    'ok/500USD/b@verify.test');
  j := create_payment_order(ph, ca[1], 'USD', 'ph@verify.test');
  op := (j->>'order_id')::uuid;
  PERFORM pg_temp.check_eq('a pass holder may buy, and the pass opens the lesson already', pg_temp.r(j) || '/' || pg_temp.st(ph, ca[1], ca[3]), 'ok/open');

  -- A second create replaces an order that never reached lava.
  oo := (create_payment_order(o, ca[1], 'USD', 'o@verify.test')->>'order_id')::uuid;
  oo2 := (create_payment_order(o, ca[1], 'USD', 'o@verify.test')->>'order_id')::uuid;
  PERFORM pg_temp.check_eq('o''s first created order is cancelled by the second',
    (SELECT status FROM payment_orders WHERE id = oo) || '/' || (SELECT status FROM payment_orders WHERE id = oo2), 'cancelled/created');

  -- ── 3. attach_lava_invoice, and one pending order per user and course ──
  PERFORM pg_temp.check_eq('attach b''s invoice', pg_temp.r(attach_lava_invoice(ob, 'inv-b')), 'ok');
  PERFORM pg_temp.check_eq('attach again, same invoice', pg_temp.r(attach_lava_invoice(ob, 'inv-b')), 'ok:already');
  PERFORM pg_temp.check_eq('another order takes the same invoice id', pg_temp.r(attach_lava_invoice(oo2, 'inv-b')), 'invoice_taken');
  j := create_payment_order(b, ca[1], 'USD', 'b@verify.test');
  PERFORM pg_temp.check_eq('a second order while b''s is pending: refused, with the pending order''s id',
    pg_temp.r(j) || '/' || ((j->>'order_id')::uuid = ob)::text, 'order_pending/true');
  PERFORM pg_temp.check_eq('o attaches its own (positive control)', pg_temp.r(attach_lava_invoice(oo2, 'inv-o')), 'ok');

  -- ── 4. A learner cannot write; reads only their own order ──────────────
  PERFORM pg_temp.check_eq('learner inserts an order',
    pg_temp.run_as(b, format('INSERT INTO public.payment_orders (user_id, course_id, offer_id, currency, amount_minor) SELECT %L, course_id, id, currency, amount_minor FROM public.course_offers WHERE course_id = %L RETURNING id::text', b, ca[1])), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner marks their own order paid',
    pg_temp.run_as(b, format('UPDATE public.payment_orders SET status = ''paid'' WHERE id = %L RETURNING id::text', ob)), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner deletes their order',
    pg_temp.run_as(b, format('DELETE FROM public.payment_orders WHERE id = %L RETURNING id::text', ob)), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner writes an offer',
    pg_temp.run_as(b, format('INSERT INTO public.course_offers (course_id, lava_offer_id, currency, amount_minor) VALUES (%L, ''x'', ''EUR'', 1) RETURNING id::text', ca[1])), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner changes a price',
    pg_temp.run_as(b, format('UPDATE public.course_offers SET amount_minor = 1 WHERE course_id = %L RETURNING id::text', ca[1])), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner writes an event',
    pg_temp.run_as(b, 'INSERT INTO public.payment_events (dedupe_key, event_type, payload) VALUES (''k'', ''x'', ''{}'') RETURNING id::text'), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner reads events', pg_temp.run_as(b, 'SELECT count(*)::text FROM public.payment_events'), 'ERR:42501');
  PERFORM pg_temp.check_eq('anon reads orders', pg_temp.run_as(NULL, 'SELECT count(*)::text FROM public.payment_orders'), 'ERR:42501');
  PERFORM pg_temp.check_eq('b reads own / o''s order; o reads own (positive control)',
    pg_temp.run_as(b, format('SELECT count(*)::text FROM public.payment_orders WHERE id = %L', ob)) || '/' ||
    pg_temp.run_as(b, format('SELECT count(*)::text FROM public.payment_orders WHERE id = %L', oo2)) || '/' ||
    pg_temp.run_as(o, format('SELECT count(*)::text FROM public.payment_orders WHERE id = %L', oo2)), '1/0/1');
  PERFORM pg_temp.check_eq('b sees only own orders in a full scan', pg_temp.run_as(b, 'SELECT count(*)::text FROM public.payment_orders'), '1');
  -- The service role writes events (the webhook route, PAY-005): positive control.
  INSERT INTO payment_events (dedupe_key, event_type, order_id, payload) VALUES
    ('v131-b-1', 'payment.success', ob, '{"buyer":{"email":"b@verify.test"}}'),
    ('v131-o-1', 'payment.success', oo2, '{"buyer":{"email":"o@verify.test"}}');
  PERFORM pg_temp.check_eq('the two deliveries are stored (positive control)',
    (SELECT count(*)::text FROM payment_events WHERE dedupe_key IN ('v131-b-1', 'v131-o-1')), '2');
  BEGIN
    INSERT INTO payment_events (dedupe_key, event_type, payload) VALUES ('v131-b-1', 'payment.success', '{}');
    PERFORM pg_temp.check_eq('a duplicate delivery (same dedupe key)', 'stored twice', 'unique_violation');
  EXCEPTION WHEN unique_violation THEN
    PERFORM pg_temp.check_eq('a duplicate delivery (same dedupe key)', 'unique_violation', 'unique_violation');
  END;

  -- ── 5. A payment opens the paid lesson ─────────────────────────────────
  v_before := pg_temp.st(b, ca[1], ca[3]) || '/' || pg_temp.st(b, ca[1], ca[2]);
  PERFORM pg_temp.check_eq('before payment: b paid / free', v_before, 'needs_entitlement/open');
  PERFORM pg_temp.check_eq('unknown invoice', pg_temp.r(record_lava_payment('inv-nope', 'c', 500, 'USD')), 'order_not_found');
  PERFORM pg_temp.check_eq('b pays', pg_temp.r(record_lava_payment('inv-b', 'ctr-b', 500, 'USD')), 'ok');
  PERFORM pg_temp.check_eq('after payment: b paid lesson / o paid lesson',
    pg_temp.st(b, ca[1], ca[3]) || '/' || pg_temp.st(o, ca[1], ca[3]), 'open/needs_entitlement');
  PERFORM pg_temp.check_eq('the entitlement row: source / source_ref is the order',
    (SELECT source || '/' || (source_ref = ob::text)::text || '/' || (revoked_at IS NULL)::text
       FROM course_entitlements WHERE user_id = b AND course_id = ca[1]), 'purchase/true/true');

  -- ── 6. A duplicate payment leaves one entitlement ──────────────────────
  PERFORM pg_temp.check_eq('b pays again (duplicate)', pg_temp.r(record_lava_payment('inv-b', 'ctr-b', 500, 'USD')), 'ok:already');
  PERFORM pg_temp.check_eq('entitlements for b on A / paid orders for b on A',
    (SELECT count(*) FROM course_entitlements WHERE user_id = b AND course_id = ca[1])::text || '/' ||
    (SELECT count(*) FROM payment_orders WHERE user_id = b AND course_id = ca[1] AND status = 'paid')::text, '1/1');

  -- ── 7. A mismatched amount or currency opens nothing ───────────────────
  PERFORM pg_temp.check_eq('o pays 499', pg_temp.r(record_lava_payment('inv-o', 'ctr-o', 499, 'USD')), 'amount_mismatch');
  PERFORM pg_temp.check_eq('o pays 500 EUR', pg_temp.r(record_lava_payment('inv-o', 'ctr-o', 500, 'EUR')), 'amount_mismatch');
  PERFORM pg_temp.check_eq('o pays NULL', pg_temp.r(record_lava_payment('inv-o', 'ctr-o', NULL, 'USD')), 'amount_mismatch');
  PERFORM pg_temp.check_eq('...o: lesson / order status / entitlement rows',
    pg_temp.st(o, ca[1], ca[3]) || '/' || (SELECT status FROM payment_orders WHERE id = oo2) || '/' ||
    (SELECT count(*) FROM course_entitlements WHERE user_id = o)::text, 'needs_entitlement/pending/0');

  -- ── 8. A teacher grant becomes the purchase ────────────────────────────
  ot := (create_payment_order(tg, ca[1], 'USD', 'tg@verify.test')->>'order_id')::uuid;
  PERFORM attach_lava_invoice(ot, 'inv-tg');
  INSERT INTO course_entitlements (user_id, course_id, source, source_ref) VALUES (tg, ca[1], 'grant', 'teacher:' || t);
  PERFORM pg_temp.check_eq('tg pays while holding a teacher grant', pg_temp.r(record_lava_payment('inv-tg', 'ctr-tg', 500, 'USD')), 'ok');
  PERFORM pg_temp.check_eq('tg''s row is now the purchase',
    (SELECT source || '/' || (source_ref = ot::text)::text FROM course_entitlements WHERE user_id = tg AND course_id = ca[1]), 'purchase/true');
  PERFORM pg_temp.check_eq('the teacher''s Close access on it',
    pg_temp.r(pg_temp.run_as(t, format('SELECT public.teacher_revoke_course_grant(%L, %L)::text', ca[1], tg))::jsonb), 'not_granted');
  PERFORM pg_temp.check_eq('...tg still open', pg_temp.st(tg, ca[1], ca[3]), 'open');

  -- ── 9. Reversals ───────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('bad kind', pg_temp.r(record_lava_reversal('inv-b', 'refund', 500)), 'invalid_kind');
  PERFORM pg_temp.check_eq('negative amount', pg_temp.r(record_lava_reversal('inv-b', 'refund_full', -1)), 'invalid_amount');
  PERFORM pg_temp.check_eq('unknown reference', pg_temp.r(record_lava_reversal('nope', 'refund_full', 500)), 'unknown_order');
  PERFORM pg_temp.check_eq('before the refund: b on A / b on B (teacher grant)',
    pg_temp.st(b, ca[1], ca[3]) || '/' || pg_temp.st(b, cb[1], cb[3]), 'open/open');
  PERFORM pg_temp.check_eq('full refund of b''s order, by invoice id', pg_temp.r(record_lava_reversal('inv-b', 'refund_full', 500)), 'ok');
  PERFORM pg_temp.check_eq('after: b on A / b on B / tg on A (another order)',
    pg_temp.st(b, ca[1], ca[3]) || '/' || pg_temp.st(b, cb[1], cb[3]) || '/' || pg_temp.st(tg, ca[1], ca[3]),
    'needs_entitlement/open/open');
  PERFORM pg_temp.check_eq('b''s order and row: status / row kept, revoked',
    (SELECT status FROM payment_orders WHERE id = ob) || '/' ||
    (SELECT (revoked_at IS NOT NULL)::text FROM course_entitlements WHERE user_id = b AND course_id = ca[1]), 'refunded/true');
  PERFORM pg_temp.check_eq('the refund again', pg_temp.r(record_lava_reversal('inv-b', 'refund_full', 500)), 'ok:already');
  v_before := pg_temp.r(record_lava_payment('inv-b', 'ctr-b', 500, 'USD'));
  PERFORM pg_temp.check_eq('a late duplicate payment does not reopen it: result / lesson / row still revoked',
    v_before || '/' || pg_temp.st(b, ca[1], ca[3]) || '/' ||
    (SELECT (revoked_at IS NOT NULL)::text FROM course_entitlements WHERE user_id = b AND course_id = ca[1]),
    'ok:already/needs_entitlement/true');

  -- Partial refund keeps access; a chargeback (matched by contract id) closes it.
  PERFORM pg_temp.check_eq('partial refund of tg, by contract id', pg_temp.r(record_lava_reversal('ctr-tg', 'refund_partial', 100)), 'ok');
  PERFORM pg_temp.check_eq('...tg: status / reversed / lesson',
    (SELECT status || '/' || reversed_minor FROM payment_orders WHERE id = ot) || '/' || pg_temp.st(tg, ca[1], ca[3]),
    'partially_refunded/100/open');
  PERFORM pg_temp.check_eq('chargeback on tg', pg_temp.r(record_lava_reversal('inv-tg', 'chargeback', 400)), 'ok');
  PERFORM pg_temp.check_eq('...tg: status / lesson', (SELECT status FROM payment_orders WHERE id = ot) || '/' || pg_temp.st(tg, ca[1], ca[3]),
    'charged_back/needs_entitlement');

  -- b buys again after the refund (a revoked row does not block).
  j := create_payment_order(b, ca[1], 'USD', 'b@verify.test');
  ob2 := (j->>'order_id')::uuid;
  PERFORM attach_lava_invoice(ob2, 'inv-b2');
  -- Paid in its own statement: a subquery in the same expression would read the snapshot from before the call.
  v_before := pg_temp.r(record_lava_payment('inv-b2', 'ctr-b2', 500, 'USD'));
  PERFORM pg_temp.check_eq('b buys again: create / pay / lesson / one row, the new order',
    pg_temp.r(j) || '/' || v_before || '/' || pg_temp.st(b, ca[1], ca[3]) || '/' ||
    (SELECT count(*)::text || ':' || bool_and(source_ref = ob2::text)::text FROM course_entitlements WHERE user_id = b AND course_id = ca[1]),
    'ok/ok/open/1:true');
  v_before := pg_temp.r(record_lava_reversal('inv-b', 'chargeback', 500));
  PERFORM pg_temp.check_eq('a late chargeback on the OLD order leaves the new purchase alone: result / lesson / row active',
    v_before || '/' || pg_temp.st(b, ca[1], ca[3]) || '/' ||
    (SELECT (revoked_at IS NULL)::text FROM course_entitlements WHERE user_id = b AND course_id = ca[1]),
    'ok:already/open/true');

  -- ── 10. A refund before its payment is applied when the payment lands ──
  orr := (create_payment_order(r, ca[1], 'USD', 'r@verify.test')->>'order_id')::uuid;
  PERFORM attach_lava_invoice(orr, 'inv-r');
  PERFORM pg_temp.check_eq('refund arrives first: held', pg_temp.r(record_lava_reversal('inv-r', 'refund_full', 500)), 'ok:held');
  PERFORM pg_temp.check_eq('...the same refund again', pg_temp.r(record_lava_reversal('inv-r', 'refund_full', 500)), 'ok:already');
  PERFORM pg_temp.check_eq('...r: status / held kind / lesson',
    (SELECT status || '/' || held_reversal_kind FROM payment_orders WHERE id = orr) || '/' || pg_temp.st(r, ca[1], ca[3]),
    'pending/refund_full/needs_entitlement');
  j := record_lava_payment('inv-r', 'ctr-r', 500, 'USD');
  PERFORM pg_temp.check_eq('the payment lands: result / status / held cleared / lesson / row revoked',
    pg_temp.r(j) || '/' || (j->>'status') || '/' ||
    (SELECT (held_reversal_kind IS NULL)::text FROM payment_orders WHERE id = orr) || '/' ||
    pg_temp.st(r, ca[1], ca[3]) || '/' ||
    (SELECT (revoked_at IS NOT NULL)::text FROM course_entitlements WHERE user_id = r AND course_id = ca[1]),
    'ok/refunded/true/needs_entitlement/true');

  -- ── 11. close_payment_order and the transition guard ───────────────────
  PERFORM pg_temp.check_eq('close a paid order', pg_temp.r(close_payment_order(ob2, 'failed')), 'bad_status');
  PERFORM pg_temp.check_eq('close o''s pending order as failed (positive control)', pg_temp.r(close_payment_order(oo2, 'failed')), 'ok');
  PERFORM pg_temp.check_eq('...then o may order again',
    pg_temp.r(create_payment_order(o, ca[1], 'USD', 'o@verify.test')), 'ok');
  v_before := pg_temp.r(record_lava_payment('inv-o', 'ctr-o', 500, 'USD'));
  PERFORM pg_temp.check_eq('a failed order lava still paid: result / status / lesson',
    v_before || '/' || (SELECT status FROM payment_orders WHERE id = oo2) || '/' || pg_temp.st(o, ca[1], ca[3]), 'ok/paid/open');
  BEGIN
    UPDATE payment_orders SET status = 'created' WHERE id = ob2;
    PERFORM pg_temp.check_eq('paid -> created by direct UPDATE', 'allowed', 'refused');
  EXCEPTION WHEN check_violation THEN
    PERFORM pg_temp.check_eq('paid -> created by direct UPDATE', 'refused', 'refused');
  END;
  BEGIN
    UPDATE payment_orders SET amount_minor = 1 WHERE id = ob2;
    PERFORM pg_temp.check_eq('amount changed after the fact', 'allowed', 'refused');
  EXCEPTION WHEN check_violation THEN
    PERFORM pg_temp.check_eq('amount changed after the fact', 'refused', 'refused');
  END;
  BEGIN
    UPDATE payment_orders SET user_id = o WHERE id = ob2;
    PERFORM pg_temp.check_eq('order moved to another buyer', 'allowed', 'refused');
  EXCEPTION WHEN check_violation THEN
    PERFORM pg_temp.check_eq('order moved to another buyer', 'refused', 'refused');
  END;

  -- ── 12. Deletion keeps the order's amount and dates ────────────────────
  SELECT paid_at, created_at INTO v_paid_at, v_created FROM payment_orders WHERE id = ob2;
  PERFORM pg_temp.check_eq('b deletes the account',
    pg_temp.run_as(b, 'SELECT (public.delete_my_account())->>''ok'''), 'true');
  PERFORM pg_temp.check_eq('b''s orders: count without user / emails left / amount+currency / dates kept',
    (SELECT count(*) FROM payment_orders WHERE id IN (ob, ob2) AND user_id IS NULL)::text || '/' ||
    (SELECT count(receipt_email) FROM payment_orders WHERE id IN (ob, ob2))::text || '/' ||
    (SELECT amount_minor || currency FROM payment_orders WHERE id = ob2) || '/' ||
    (SELECT (paid_at = v_paid_at AND created_at = v_created)::text FROM payment_orders WHERE id = ob2),
    '2/0/500USD/true');
  PERFORM pg_temp.check_eq('event payloads: b''s redacted / o''s untouched (positive control)',
    (SELECT payload->>'redacted' FROM payment_events WHERE dedupe_key = 'v131-b-1') || '/' ||
    (SELECT payload->'buyer'->>'email' FROM payment_events WHERE dedupe_key = 'v131-o-1'),
    'account_deleted/o@verify.test');
  PERFORM pg_temp.check_eq('o''s orders keep their buyer and email',
    (SELECT count(*) FROM payment_orders WHERE user_id = o AND receipt_email IS NOT NULL)::text, '3');
  PERFORM pg_temp.check_eq('b''s entitlements are gone; the deleted account cannot order',
    (SELECT count(*) FROM course_entitlements WHERE user_id = b)::text || '/' ||
    pg_temp.r(create_payment_order(b, ca[1], 'USD', 'b@verify.test')), '0/user_not_found');

  RAISE NOTICE 'PASS-131: % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
