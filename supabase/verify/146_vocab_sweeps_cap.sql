-- ============================================================
-- supabase/verify/146_vocab_sweeps_cap.sql — VOC-015 (#440)
--
-- Full protocol for migration 146. NOT a migration: run after 146 is applied, as postgres. Seeds
-- its own data and ROLLS BACK. A failed assertion aborts with "PASS-146 FAIL: ...". Every denial
-- has a positive control beside it. Each sweep's cap cells run from a fresh claim state.
-- ============================================================
BEGIN;

CREATE TEMP TABLE tally (cells INTEGER NOT NULL);
INSERT INTO tally VALUES (0);

-- Runs p_sql as p_role (sub = p_user when given); its single text value, or 'ERR:<sqlstate>'.
CREATE FUNCTION pg_temp.as_role(p_role TEXT, p_user UUID, p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', jsonb_strip_nulls(jsonb_build_object('sub', p_user, 'role', p_role))::text, true);
  PERFORM set_config('role', p_role, true);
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
    RAISE EXCEPTION 'PASS-146 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- The sweep's list for p_kind ('translation' or 'extras'), as the cron asks for it.
CREATE FUNCTION pg_temp.listed(p_kind TEXT)
RETURNS UUID[] LANGUAGE sql AS $$
  SELECT CASE WHEN p_kind = 'translation' THEN ARRAY(SELECT * FROM vocab_pending_translations(500))
              ELSE ARRAY(SELECT * FROM vocab_pending_extras(500)) END
$$;

DO $$
DECLARE
  cap UUID := gen_random_uuid();  -- a learner with 3 waiting words, near the cap
  oth UUID := gen_random_uuid();  -- another learner with 1 waiting word
  k TEXT; other_kind TEXT;
  w UUID[]; w_oth UUID; ids UUID[]; lim INTEGER := vocab_ai_daily_limit();
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT u, 'authenticated', 'authenticated', 'v146-' || tag || '-' || u || '@verify.test'
  FROM (VALUES (cap, 'cap'), (oth, 'oth')) x(u, tag);

  -- ── 1. Who may call ───────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('anon: vocab_pending_translations denied',
    pg_temp.as_role('anon', NULL, 'SELECT count(*)::text FROM public.vocab_pending_translations(10)'), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: vocab_pending_translations denied',
    pg_temp.as_role('authenticated', cap, 'SELECT count(*)::text FROM public.vocab_pending_translations(10)'), 'ERR:42501');
  PERFORM pg_temp.check_eq('anon: vocab_pending_extras denied',
    pg_temp.as_role('anon', NULL, 'SELECT count(*)::text FROM public.vocab_pending_extras(10)'), 'ERR:42501');
  PERFORM pg_temp.check_eq('learner: vocab_pending_extras denied',
    pg_temp.as_role('authenticated', cap, 'SELECT count(*)::text FROM public.vocab_pending_extras(10)'), 'ERR:42501');
  PERFORM pg_temp.check_eq('service_role: both lists run [positive control]',
    (pg_temp.as_role('service_role', NULL, 'SELECT count(*)::text FROM public.vocab_pending_translations(10)') NOT LIKE 'ERR:%')::text || '/' ||
    (pg_temp.as_role('service_role', NULL, 'SELECT count(*)::text FROM public.vocab_pending_extras(10)') NOT LIKE 'ERR:%')::text,
    'true/true');

  -- ── 2. The cap in each sweep's list ───────────────────────────────────
  FOREACH k IN ARRAY ARRAY['translation', 'extras'] LOOP
    other_kind := CASE WHEN k = 'translation' THEN 'extras' ELSE 'translation' END;
    DELETE FROM vocab_ai_claims WHERE user_id IN (cap, oth);
    DELETE FROM vocab_words WHERE user_id IN (cap, oth);
    -- The translation sweep wants no translation; the extras sweep wants one and no extras.
    INSERT INTO vocab_words (user_id, phrase, origin, created_at, translation, translation_source)
    SELECT cap, 'v146 phrase ' || i, 'typed', '2000-01-01'::timestamptz + i * interval '1 second',
           CASE WHEN k = 'extras' THEN 'перевод' END, CASE WHEN k = 'extras' THEN 'learner' END
    FROM generate_series(1, 3) i;
    INSERT INTO vocab_words (user_id, phrase, origin, created_at, translation, translation_source)
    VALUES (oth, 'v146 other', 'typed', '2000-01-02',
            CASE WHEN k = 'extras' THEN 'перевод' END, CASE WHEN k = 'extras' THEN 'learner' END)
    RETURNING id INTO w_oth;
    w := ARRAY(SELECT id FROM vocab_words WHERE user_id = cap ORDER BY created_at);

    ids := pg_temp.listed(k);
    PERFORM pg_temp.check_eq(k || ': a learner with no claims has all 3 listed [positive control]',
      (SELECT count(*) FROM unnest(ids) x WHERE x = ANY (w))::text, '3');

    -- 2 under the cap, made of both kinds: the shared count.
    INSERT INTO vocab_ai_claims (user_id, kind, claimed_at)
    SELECT cap, CASE WHEN i % 2 = 0 THEN k ELSE other_kind END, now() - interval '1 hour'
    FROM generate_series(1, lim - 2) i;
    -- Not counted: claims older than 24 hours, and speech claims.
    INSERT INTO vocab_ai_claims (user_id, kind, claimed_at)
    SELECT cap, k, now() - interval '25 hours' FROM generate_series(1, 10);
    INSERT INTO vocab_ai_claims (user_id, kind, claimed_at)
    SELECT cap, 'speech', now() - interval '1 hour' FROM generate_series(1, lim);
    ids := pg_temp.listed(k);
    PERFORM pg_temp.check_eq(k || ': a learner 2 under the cap has exactly 2 of 3 listed [positive control]',
      (SELECT count(*) FROM unnest(ids) x WHERE x = ANY (w))::text, '2');
    PERFORM pg_temp.check_eq(k || ': ... the 2 oldest',
      (w[1] = ANY (ids) AND w[2] = ANY (ids) AND NOT w[3] = ANY (ids))::text, 'true');
    PERFORM pg_temp.check_eq(k || ': ... in oldest-first order',
      (array_position(ids, w[1]) < array_position(ids, w[2]))::text, 'true');
    PERFORM pg_temp.check_eq(k || ': another learner is listed beside them [positive control]',
      (w_oth = ANY (ids))::text, 'true');

    INSERT INTO vocab_ai_claims (user_id, kind, claimed_at)
    SELECT cap, other_kind, now() - interval '1 hour' FROM generate_series(1, 2);
    ids := pg_temp.listed(k);
    PERFORM pg_temp.check_eq(k || ': a learner at the cap (the other kind filled it) has none listed',
      (SELECT count(*) FROM unnest(ids) x WHERE x = ANY (w))::text, '0');
    PERFORM pg_temp.check_eq(k || ': another learner is still listed [positive control]',
      (w_oth = ANY (ids))::text, 'true');

    INSERT INTO vocab_ai_claims (user_id, kind, claimed_at)
    SELECT cap, k, now() - interval '1 hour' FROM generate_series(1, 5);
    ids := pg_temp.listed(k);
    PERFORM pg_temp.check_eq(k || ': a learner over the cap has none listed',
      (SELECT count(*) FROM unnest(ids) x WHERE x = ANY (w))::text, '0');

    DELETE FROM vocab_ai_claims WHERE user_id = cap AND kind IN ('translation', 'extras')
      AND claimed_at > now() - interval '24 hours';
    ids := pg_temp.listed(k);
    PERFORM pg_temp.check_eq(k || ': claims older than 24 hours and speech claims do not count',
      (SELECT count(*) FROM unnest(ids) x WHERE x = ANY (w))::text, '3');

    -- The batch limit still holds.
    PERFORM pg_temp.check_eq(k || ': p_limit 1 lists one word',
      (SELECT count(*) FROM (SELECT * FROM (SELECT CASE WHEN k = 'translation'
         THEN ARRAY(SELECT * FROM vocab_pending_translations(1)) ELSE ARRAY(SELECT * FROM vocab_pending_extras(1)) END) a(x)) s,
         unnest(s.x))::text, '1');
  END LOOP;

  RAISE NOTICE 'PASS-146 PASS: 146 full protocol, % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
