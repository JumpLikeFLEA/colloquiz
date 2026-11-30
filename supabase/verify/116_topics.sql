-- ============================================================
-- supabase/verify/116_topics.sql
--
-- CNT-020 full protocol for migration 116 (needs 082, 083 and 102 applied).
-- NOT a migration: run after 116 is applied, as postgres. Seeds its own data
-- and ROLLS BACK. A failed assertion aborts with "CNT-020 FAIL: ...". Every
-- denial is paired with a positive control: the same call or read succeeding
-- for the caller who should be able to make it.
-- ============================================================
BEGIN;

-- Runs p_sql as the user; returns its single text value, or 'ERR:<sqlstate>'.
CREATE FUNCTION pg_temp.as_user(p_user UUID, p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('role', 'authenticated', true);
  EXECUTE p_sql INTO v;
  PERFORM set_config('role', 'postgres', true);
  RETURN v;
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('role', 'postgres', true);
  RETURN 'ERR:' || SQLSTATE;
END;
$$;

CREATE FUNCTION pg_temp.as_anon(p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  PERFORM set_config('role', 'anon', true);
  EXECUTE p_sql INTO v;
  PERFORM set_config('role', 'postgres', true);
  RETURN v;
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('role', 'postgres', true);
  RETURN 'ERR:' || SQLSTATE;
END;
$$;

CREATE FUNCTION pg_temp.as_service(p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  PERFORM set_config('role', 'service_role', true);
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
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'CNT-020 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- The caller's links of a course, as "code,code" in code order ('' for none).
CREATE FUNCTION pg_temp.links_sql(p_course UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT format('SELECT COALESCE(string_agg(topic_code, '','' ORDER BY topic_code), '''') FROM public.course_topics WHERE course_id = %L', p_course);
$$;

CREATE FUNCTION pg_temp.links(p_course UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(topic_code, ',' ORDER BY topic_code), '') FROM course_topics WHERE course_id = p_course;
$$;

DO $$
DECLARE
  a    UUID := gen_random_uuid();  -- admin, no seat
  p    UUID := gen_random_uuid();  -- plain user: no seat
  tm   UUID := gen_random_uuid();  -- seated, active, topics switch ON
  tu   UUID := gen_random_uuid();  -- seated, active, switch OFF ("plain author"); edits c_own
  tl   UUID := gen_random_uuid();  -- seated, LAPSED, switch ON; edits c_lapsed
  c_pub    UUID := gen_random_uuid();  -- published, edited by tu
  c_draft  UUID := gen_random_uuid();  -- draft, edited by tu
  c_other  UUID := gen_random_uuid();  -- published, edited by nobody seeded
  c_lapsed UUID := gen_random_uuid();  -- draft, edited by tl
  v_all  TEXT;
  v_rev  TEXT;
  v_n    INTEGER;
BEGIN
  INSERT INTO auth.users (id, aud, role, email) VALUES
    (a,  'authenticated', 'authenticated', 'a-'  || a  || '@verify.test'),
    (p,  'authenticated', 'authenticated', 'p-'  || p  || '@verify.test'),
    (tm, 'authenticated', 'authenticated', 'tm-' || tm || '@verify.test'),
    (tu, 'authenticated', 'authenticated', 'tu-' || tu || '@verify.test'),
    (tl, 'authenticated', 'authenticated', 'tl-' || tl || '@verify.test');
  UPDATE profiles SET role = 'admin' WHERE id = a;

  INSERT INTO author_seats (user_id, kind, public_name, expires_at, granted_by) VALUES
    (tm, 'teacher', 'Seat TM', NULL,                       a),
    (tu, 'teacher', 'Seat TU', NULL,                       a),
    (tl, 'teacher', 'Seat TL', now() - interval '3 days',  a);

  INSERT INTO courses (id, slug, title, subtitle, status, level, cover_image_url) VALUES
    (c_pub,    'verify-116-pub-'    || left(c_pub::text, 8),    'V pub',    'S', 'published', 'A2', 'https://example.test/c.png'),
    (c_draft,  'verify-116-draft-'  || left(c_draft::text, 8),  'V draft',  NULL, 'draft',    'B1', NULL),
    (c_other,  'verify-116-other-'  || left(c_other::text, 8),  'V other',  'S', 'published', 'B2', 'https://example.test/c.png'),
    (c_lapsed, 'verify-116-lapsed-' || left(c_lapsed::text, 8), 'V lapsed', NULL, 'draft',    'A2', NULL);
  INSERT INTO course_editors (course_id, user_id, granted_by) VALUES
    (c_pub, tu, a), (c_draft, tu, a), (c_lapsed, tl, a);

  -- 1. The seed and the column default --------------------------------------
  PERFORM pg_temp.check_eq('the seed: 8 topics in the owner''s order, none retired',
    (SELECT count(*)::text || ':' || string_agg(code, ',' ORDER BY position) || ':' || count(archived_at)::text FROM topics),
    '8:travel,movies,songs,grammar,conversational,relationships,idioms,phrasal-verbs:0');
  PERFORM pg_temp.check_eq('...positions are 1..8',
    (SELECT string_agg(position::text, ',' ORDER BY position) FROM topics), '1,2,3,4,5,6,7,8');
  PERFORM pg_temp.check_eq('a seat added without the switch has can_manage_topics = false (3 seats, 0 on)',
    (SELECT count(*)::text || '/' || count(*) FILTER (WHERE can_manage_topics)::text FROM author_seats WHERE user_id IN (tm, tu, tl)), '3/0');

  -- 2. Table privileges --------------------------------------------------------
  PERFORM pg_temp.check_eq('anon reads topics: 8 rows',
    pg_temp.as_anon('SELECT count(*)::text FROM public.topics'), '8');
  PERFORM pg_temp.check_eq('authenticated reads topics: 8 rows',
    pg_temp.as_user(p, 'SELECT count(*)::text FROM public.topics'), '8');
  PERFORM pg_temp.check_eq('anon cannot INSERT into topics (42501)',
    pg_temp.as_anon('WITH i AS (INSERT INTO public.topics (code, label_en, label_ru, position) VALUES (''zz'', ''Z'', ''Z'', 99) RETURNING 1) SELECT count(*)::text FROM i'), 'ERR:42501');
  PERFORM pg_temp.check_eq('admin cannot INSERT into topics directly either (42501)',
    pg_temp.as_user(a, 'WITH i AS (INSERT INTO public.topics (code, label_en, label_ru, position) VALUES (''zz'', ''Z'', ''Z'', 99) RETURNING 1) SELECT count(*)::text FROM i'), 'ERR:42501');
  PERFORM pg_temp.check_eq('authenticated cannot UPDATE topics (42501)',
    pg_temp.as_user(tm, 'WITH u AS (UPDATE public.topics SET label_en = ''X'' RETURNING 1) SELECT count(*)::text FROM u'), 'ERR:42501');
  PERFORM pg_temp.check_eq('anon cannot DELETE from topics (42501)',
    pg_temp.as_anon('WITH d AS (DELETE FROM public.topics RETURNING 1) SELECT count(*)::text FROM d'), 'ERR:42501');
  PERFORM pg_temp.check_eq('authenticated cannot INSERT into course_topics (42501)',
    pg_temp.as_user(tu, format('WITH i AS (INSERT INTO public.course_topics (course_id, topic_code) VALUES (%L, ''songs'') RETURNING 1) SELECT count(*)::text FROM i', c_pub)), 'ERR:42501');
  PERFORM pg_temp.check_eq('anon cannot INSERT into course_topics (42501)',
    pg_temp.as_anon(format('WITH i AS (INSERT INTO public.course_topics (course_id, topic_code) VALUES (%L, ''songs'') RETURNING 1) SELECT count(*)::text FROM i', c_pub)), 'ERR:42501');
  PERFORM pg_temp.check_eq('authenticated cannot UPDATE course_topics (42501)',
    pg_temp.as_user(tu, 'WITH u AS (UPDATE public.course_topics SET topic_code = ''songs'' RETURNING 1) SELECT count(*)::text FROM u'), 'ERR:42501');
  PERFORM pg_temp.check_eq('authenticated cannot DELETE from course_topics (42501)',
    pg_temp.as_user(tu, 'WITH d AS (DELETE FROM public.course_topics RETURNING 1) SELECT count(*)::text FROM d'), 'ERR:42501');
  -- RLS (no write policy) would also refuse a write with 42501, so the grants
  -- are checked directly: a stray GRANT must fail this script on its own.
  PERFORM pg_temp.check_eq('no INSERT, UPDATE or DELETE privilege for anon or authenticated on either table',
    (SELECT count(*)::text FROM (VALUES ('anon'), ('authenticated')) r(role)
       CROSS JOIN (VALUES ('public.topics'), ('public.course_topics')) t(tbl)
       CROSS JOIN (VALUES ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE')) pr(priv)
      WHERE has_table_privilege(r.role, t.tbl, pr.priv)), '0');
  PERFORM pg_temp.check_eq('...SELECT for both roles on both tables (positive control)',
    (SELECT count(*)::text FROM (VALUES ('anon'), ('authenticated')) r(role)
       CROSS JOIN (VALUES ('public.topics'), ('public.course_topics')) t(tbl)
      WHERE has_table_privilege(r.role, t.tbl, 'SELECT')), '4');
  PERFORM pg_temp.check_eq('...and nothing was written (no course has links yet)',
    (SELECT count(*)::text FROM course_topics WHERE course_id IN (c_pub, c_draft, c_other, c_lapsed)), '0');

  -- 3. Function privileges -----------------------------------------------------
  PERFORM pg_temp.check_eq('authenticated cannot call _can_manage_topics',
    has_function_privilege('authenticated', 'public._can_manage_topics(uuid)', 'EXECUTE')::text, 'false');
  PERFORM pg_temp.check_eq('authenticated cannot call _apply_course_topics',
    has_function_privilege('authenticated', 'public._apply_course_topics(uuid, text[])', 'EXECUTE')::text, 'false');
  PERFORM pg_temp.check_eq('anon cannot call _apply_course_topics',
    has_function_privilege('anon', 'public._apply_course_topics(uuid, text[])', 'EXECUTE')::text, 'false');
  PERFORM pg_temp.check_eq('service_role can call _apply_course_topics (positive control)',
    has_function_privilege('service_role', 'public._apply_course_topics(uuid, text[])', 'EXECUTE')::text, 'true');
  PERFORM pg_temp.check_eq('an admin''s direct _apply_course_topics call is refused (42501)',
    pg_temp.as_user(a, format('SELECT (public._apply_course_topics(%L, ARRAY[''songs'']))->>''ok''', c_pub)), 'ERR:42501');
  PERFORM pg_temp.check_eq('anon cannot call set_course_topics, create_topic or set_author_seat_topics',
    (has_function_privilege('anon', 'public.set_course_topics(uuid, text[])', 'EXECUTE')
     OR has_function_privilege('anon', 'public.create_topic(text, text, text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.set_author_seat_topics(uuid, boolean)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.can_manage_topics()', 'EXECUTE'))::text, 'false');
  PERFORM pg_temp.check_eq('authenticated can call them (positive control: the gate is inside)',
    (has_function_privilege('authenticated', 'public.set_course_topics(uuid, text[])', 'EXECUTE')
     AND has_function_privilege('authenticated', 'public.create_topic(text, text, text)', 'EXECUTE')
     AND has_function_privilege('authenticated', 'public.set_author_seat_topics(uuid, boolean)', 'EXECUTE')
     AND has_function_privilege('authenticated', 'public.can_manage_topics()', 'EXECUTE'))::text, 'true');

  -- 4. The switch ------------------------------------------------------------
  PERFORM pg_temp.check_eq('a seated teacher cannot switch themselves on',
    pg_temp.as_user(tu, format('SELECT (public.set_author_seat_topics(%L, true))->>''error''', tu)), 'forbidden');
  PERFORM pg_temp.check_eq('a plain user cannot set the switch',
    pg_temp.as_user(p, format('SELECT (public.set_author_seat_topics(%L, true))->>''error''', tm)), 'forbidden');
  PERFORM pg_temp.check_eq('...the rows are unchanged',
    (SELECT count(*) FILTER (WHERE can_manage_topics)::text FROM author_seats WHERE user_id IN (tm, tu, tl)), '0');
  PERFORM pg_temp.check_eq('the admin switches tm on (positive control)',
    pg_temp.as_user(a, format('SELECT (public.set_author_seat_topics(%L, true))->>''ok''', tm)), 'true');
  PERFORM pg_temp.check_eq('the admin switches the lapsed tl on (the flag can be held while lapsed)',
    pg_temp.as_user(a, format('SELECT (public.set_author_seat_topics(%L, true))->>''ok''', tl)), 'true');
  PERFORM pg_temp.check_eq('a granted teacher cannot switch a colleague on (the switch is not admin)',
    pg_temp.as_user(tm, format('SELECT (public.set_author_seat_topics(%L, true))->>''error''', tu)), 'forbidden');
  PERFORM pg_temp.check_eq('a user with no seat: seat_not_found',
    pg_temp.as_user(a, format('SELECT (public.set_author_seat_topics(%L, true))->>''error''', p)), 'seat_not_found');
  PERFORM pg_temp.check_eq('a NULL value: invalid_value',
    pg_temp.as_user(a, format('SELECT (public.set_author_seat_topics(%L, NULL))->>''error''', tm)), 'invalid_value');
  PERFORM pg_temp.check_eq('...rows: tm on, tl on, tu off',
    (SELECT string_agg(public_name || '=' || can_manage_topics::text, ',' ORDER BY public_name) FROM author_seats WHERE user_id IN (tm, tu, tl)),
    'Seat TL=true,Seat TM=true,Seat TU=false');

  PERFORM pg_temp.check_eq('can_manage_topics(): admin true',
    pg_temp.as_user(a, 'SELECT public.can_manage_topics()::text'), 'true');
  PERFORM pg_temp.check_eq('can_manage_topics(): active seat with the switch true',
    pg_temp.as_user(tm, 'SELECT public.can_manage_topics()::text'), 'true');
  PERFORM pg_temp.check_eq('can_manage_topics(): lapsed seat with the switch false',
    pg_temp.as_user(tl, 'SELECT public.can_manage_topics()::text'), 'false');
  PERFORM pg_temp.check_eq('can_manage_topics(): active seat without the switch false',
    pg_temp.as_user(tu, 'SELECT public.can_manage_topics()::text'), 'false');
  PERFORM pg_temp.check_eq('can_manage_topics(): plain user false',
    pg_temp.as_user(p, 'SELECT public.can_manage_topics()::text'), 'false');

  PERFORM pg_temp.check_eq('author_seats_list carries can_manage_topics (and still can_import)',
    pg_temp.as_user(a, format(
      'SELECT string_agg(public_name || ''='' || can_manage_topics::text || ''/'' || can_import::text, '','' ORDER BY public_name) FROM public.author_seats_list() WHERE user_id IN (%L, %L, %L)',
      tm, tu, tl)),
    'Seat TL=true/false,Seat TM=true/false,Seat TU=false/false');
  PERFORM pg_temp.check_eq('a seated teacher still cannot read author_seats_list (42501)',
    pg_temp.as_user(tm, 'SELECT count(*)::text FROM public.author_seats_list()'), 'ERR:42501');

  -- 5. Topic RPCs: who may ---------------------------------------------------
  PERFORM pg_temp.check_eq('create refused for a plain author (active seat, switch off)',
    pg_temp.as_user(tu, 'SELECT (public.create_topic(''verify-a'', ''Verify A'', ''Проверка А''))->>''error'''), 'forbidden');
  PERFORM pg_temp.check_eq('create refused for a lapsed seat with the switch on',
    pg_temp.as_user(tl, 'SELECT (public.create_topic(''verify-a'', ''Verify A'', ''Проверка А''))->>''error'''), 'forbidden');
  PERFORM pg_temp.check_eq('create refused for a plain user',
    pg_temp.as_user(p, 'SELECT (public.create_topic(''verify-a'', ''Verify A'', ''Проверка А''))->>''error'''), 'forbidden');
  PERFORM pg_temp.check_eq('...nothing was created',
    (SELECT count(*)::text FROM topics WHERE code = 'verify-a'), '0');
  PERFORM pg_temp.check_eq('create allowed for an active seat with the switch (positive control)',
    pg_temp.as_user(tm, 'SELECT (public.create_topic(''verify-a'', ''  Verify A  '', ''Проверка А''))->>''ok'''), 'true');
  PERFORM pg_temp.check_eq('...appended at position 9, label trimmed',
    (SELECT position::text || '|' || label_en FROM topics WHERE code = 'verify-a'), '9|Verify A');
  PERFORM pg_temp.check_eq('create allowed for an admin',
    pg_temp.as_user(a, 'SELECT (public.create_topic(''verify-b'', ''Verify B'', ''Проверка Б''))->>''ok'''), 'true');
  PERFORM pg_temp.check_eq('...at position 10',
    (SELECT position::text FROM topics WHERE code = 'verify-b'), '10');
  PERFORM pg_temp.check_eq('create: code_taken',
    pg_temp.as_user(a, 'SELECT (public.create_topic(''songs'', ''X'', ''X''))->>''error'''), 'code_taken');
  PERFORM pg_temp.check_eq('create: code_invalid (upper case)',
    pg_temp.as_user(a, 'SELECT (public.create_topic(''Songs2'', ''X'', ''X''))->>''error'''), 'code_invalid');
  PERFORM pg_temp.check_eq('create: code_invalid (one character)',
    pg_temp.as_user(a, 'SELECT (public.create_topic(''s'', ''X'', ''X''))->>''error'''), 'code_invalid');
  PERFORM pg_temp.check_eq('create: code_invalid (41 characters)',
    pg_temp.as_user(a, format('SELECT (public.create_topic(%L, ''X'', ''X''))->>''error''', repeat('a', 41))), 'code_invalid');
  PERFORM pg_temp.check_eq('create: code_invalid (trailing hyphen)',
    pg_temp.as_user(a, 'SELECT (public.create_topic(''abc-'', ''X'', ''X''))->>''error'''), 'code_invalid');
  PERFORM pg_temp.check_eq('create: a 40-character code is accepted (positive control at the edge)',
    pg_temp.as_user(a, format('SELECT (public.create_topic(%L, ''X'', ''X''))->>''ok''', repeat('b', 40))), 'true');
  PERFORM pg_temp.check_eq('create: label_invalid (blank Russian label)',
    pg_temp.as_user(a, 'SELECT (public.create_topic(''verify-c'', ''X'', ''   ''))->>''error'''), 'label_invalid');
  PERFORM pg_temp.check_eq('create: label_invalid (41-character English label)',
    pg_temp.as_user(a, format('SELECT (public.create_topic(''verify-c'', %L, ''X''))->>''error''', repeat('x', 41))), 'label_invalid');

  PERFORM pg_temp.check_eq('rename refused for a plain author',
    pg_temp.as_user(tu, 'SELECT (public.update_topic_labels(''songs'', ''Tunes'', ''Мелодии''))->>''error'''), 'forbidden');
  PERFORM pg_temp.check_eq('rename refused for a lapsed seat with the switch on',
    pg_temp.as_user(tl, 'SELECT (public.update_topic_labels(''songs'', ''Tunes'', ''Мелодии''))->>''error'''), 'forbidden');
  PERFORM pg_temp.check_eq('...labels unchanged',
    (SELECT label_en || '/' || label_ru FROM topics WHERE code = 'songs'), 'Songs/Песни');
  PERFORM pg_temp.check_eq('rename allowed for the active seat with the switch (positive control)',
    pg_temp.as_user(tm, 'SELECT (public.update_topic_labels(''songs'', ''Tunes '', ''Мелодии''))->>''ok'''), 'true');
  PERFORM pg_temp.check_eq('...labels changed and trimmed, code unchanged',
    (SELECT code || ':' || label_en || '/' || label_ru FROM topics WHERE code = 'songs'), 'songs:Tunes/Мелодии');
  PERFORM pg_temp.check_eq('rename allowed for an admin',
    pg_temp.as_user(a, 'SELECT (public.update_topic_labels(''songs'', ''Songs'', ''Песни''))->>''ok'''), 'true');
  PERFORM pg_temp.check_eq('rename: topic_not_found',
    pg_temp.as_user(a, 'SELECT (public.update_topic_labels(''no-such'', ''X'', ''X''))->>''error'''), 'topic_not_found');
  PERFORM pg_temp.check_eq('rename: label_invalid',
    pg_temp.as_user(a, 'SELECT (public.update_topic_labels(''songs'', '''', ''X''))->>''error'''), 'label_invalid');

  PERFORM pg_temp.check_eq('archive refused for a plain author',
    pg_temp.as_user(tu, 'SELECT (public.set_topic_archived(''verify-b'', true))->>''error'''), 'forbidden');
  PERFORM pg_temp.check_eq('archive refused for a lapsed seat with the switch on',
    pg_temp.as_user(tl, 'SELECT (public.set_topic_archived(''verify-b'', true))->>''error'''), 'forbidden');
  PERFORM pg_temp.check_eq('...still active',
    (SELECT (archived_at IS NULL)::text FROM topics WHERE code = 'verify-b'), 'true');
  PERFORM pg_temp.check_eq('archive allowed for the active seat with the switch (positive control)',
    pg_temp.as_user(tm, 'SELECT (public.set_topic_archived(''verify-b'', true))->>''ok'''), 'true');
  PERFORM pg_temp.check_eq('...retired',
    (SELECT (archived_at IS NOT NULL)::text FROM topics WHERE code = 'verify-b'), 'true');
  PERFORM pg_temp.check_eq('restore allowed for an admin',
    pg_temp.as_user(a, 'SELECT (public.set_topic_archived(''verify-b'', false))->>''ok'''), 'true');
  PERFORM pg_temp.check_eq('...active again',
    (SELECT (archived_at IS NULL)::text FROM topics WHERE code = 'verify-b'), 'true');
  PERFORM pg_temp.check_eq('archive: topic_not_found',
    pg_temp.as_user(a, 'SELECT (public.set_topic_archived(''no-such'', true))->>''error'''), 'topic_not_found');

  -- Reorder. The full set is every topic, retired ones included.
  SELECT string_agg(quote_literal(code), ',' ORDER BY position), count(*)
    INTO v_all, v_n FROM topics;
  SELECT string_agg(quote_literal(code), ',' ORDER BY position DESC) INTO v_rev FROM topics;
  PERFORM pg_temp.check_eq('reorder refused for a plain author',
    pg_temp.as_user(tu, format('SELECT (public.reorder_topics(ARRAY[%s]))->>''error''', v_rev)), 'forbidden');
  PERFORM pg_temp.check_eq('reorder refused for a lapsed seat with the switch on',
    pg_temp.as_user(tl, format('SELECT (public.reorder_topics(ARRAY[%s]))->>''error''', v_rev)), 'forbidden');
  PERFORM pg_temp.check_eq('...order unchanged (travel first)',
    (SELECT code FROM topics ORDER BY position LIMIT 1), 'travel');
  PERFORM pg_temp.check_eq('reorder with a code missing: codes_mismatch',
    pg_temp.as_user(a, format('SELECT (public.reorder_topics((ARRAY[%s])[1:%s]))->>''error''', v_rev, v_n - 1)), 'codes_mismatch');
  PERFORM pg_temp.check_eq('reorder with an extra code: codes_mismatch',
    pg_temp.as_user(a, format('SELECT (public.reorder_topics(ARRAY[%s, ''no-such'']))->>''error''', v_rev)), 'codes_mismatch');
  PERFORM pg_temp.check_eq('reorder with a duplicate in place of one: codes_mismatch',
    pg_temp.as_user(a, format('SELECT (public.reorder_topics((ARRAY[%s])[1:%s] || ARRAY[''travel'']))->>''error''', v_all, v_n - 1)), 'codes_mismatch');
  PERFORM pg_temp.check_eq('...order unchanged after the refusals',
    (SELECT code FROM topics ORDER BY position LIMIT 1), 'travel');
  -- Retire one before the positive reorder, so the full set includes a retired code.
  PERFORM pg_temp.as_user(a, 'SELECT (public.set_topic_archived(''verify-b'', true))->>''ok''');
  PERFORM pg_temp.check_eq('reorder without the retired code: codes_mismatch',
    pg_temp.as_user(a, format('SELECT (public.reorder_topics(array_remove(ARRAY[%s], ''verify-b'')))->>''error''', v_rev)), 'codes_mismatch');
  PERFORM pg_temp.check_eq('reorder allowed for the active seat with the switch, retired code included (positive control)',
    pg_temp.as_user(tm, format('SELECT (public.reorder_topics(ARRAY[%s]))->>''ok''', v_rev)), 'true');
  PERFORM pg_temp.check_eq('...positions are 1..n in the new order',
    (SELECT (string_agg(quote_literal(code), ',' ORDER BY position) = v_rev)::text
            || '|' || (min(position) = 1 AND max(position) = v_n AND count(DISTINCT position) = v_n)::text FROM topics),
    'true|true');
  PERFORM pg_temp.check_eq('reorder allowed for an admin (back to the original order)',
    pg_temp.as_user(a, format('SELECT (public.reorder_topics(ARRAY[%s]))->>''ok''', v_all)), 'true');
  PERFORM pg_temp.check_eq('...travel first again',
    (SELECT code FROM topics ORDER BY position LIMIT 1), 'travel');

  -- 6. Course topics -----------------------------------------------------------
  PERFORM pg_temp.check_eq('set_course_topics refused on another author''s course',
    pg_temp.as_user(tu, format('SELECT (public.set_course_topics(%L, ARRAY[''songs'']))->>''error''', c_other)), 'forbidden');
  PERFORM pg_temp.check_eq('set_course_topics refused for a topics manager who does not edit the course',
    pg_temp.as_user(tm, format('SELECT (public.set_course_topics(%L, ARRAY[''songs'']))->>''error''', c_pub)), 'forbidden');
  PERFORM pg_temp.check_eq('set_course_topics refused on a lapsed seat''s own course',
    pg_temp.as_user(tl, format('SELECT (public.set_course_topics(%L, ARRAY[''songs'']))->>''error''', c_lapsed)), 'forbidden');
  PERFORM pg_temp.check_eq('set_course_topics refused for a plain user',
    pg_temp.as_user(p, format('SELECT (public.set_course_topics(%L, ARRAY[''songs'']))->>''error''', c_pub)), 'forbidden');
  PERFORM pg_temp.check_eq('...none of those wrote a link',
    (SELECT count(*)::text FROM course_topics WHERE course_id IN (c_pub, c_draft, c_other, c_lapsed)), '0');
  PERFORM pg_temp.check_eq('set_course_topics allowed on one''s own course (positive control, a duplicate ignored)',
    pg_temp.as_user(tu, format('SELECT (public.set_course_topics(%L, ARRAY[''songs'', ''idioms'', ''songs'']))->>''ok''', c_pub)), 'true');
  PERFORM pg_temp.check_eq('...links are idioms,songs',
    pg_temp.links(c_pub), 'idioms,songs');
  PERFORM pg_temp.check_eq('an admin may set any course''s topics',
    pg_temp.as_user(a, format('SELECT (public.set_course_topics(%L, ARRAY[''travel'']))->>''ok''', c_other)), 'true');
  PERFORM pg_temp.check_eq('an admin on a missing course: course_not_found',
    pg_temp.as_user(a, format('SELECT (public.set_course_topics(%L, ARRAY[''travel'']))->>''error''', gen_random_uuid())), 'course_not_found');
  PERFORM pg_temp.check_eq('an unknown code: unknown_topic, naming it',
    pg_temp.as_user(tu, format('SELECT (public.set_course_topics(%L, ARRAY[''songs'', ''no-such'']))::text', c_pub)),
    '{"ok": false, "code": "no-such", "error": "unknown_topic"}');
  PERFORM pg_temp.check_eq('a retired code: retired_topic, naming it',
    pg_temp.as_user(tu, format('SELECT (public.set_course_topics(%L, ARRAY[''songs'', ''verify-b'']))::text', c_pub)),
    '{"ok": false, "code": "verify-b", "error": "retired_topic"}');
  PERFORM pg_temp.check_eq('...refusals left the links as they were',
    pg_temp.links(c_pub), 'idioms,songs');

  -- A retired link survives a set that omits it.
  PERFORM pg_temp.check_eq('restore verify-b and tag c_pub with it',
    pg_temp.as_user(a, 'SELECT (public.set_topic_archived(''verify-b'', false))->>''ok''')
    || pg_temp.as_user(tu, format('SELECT (public.set_course_topics(%L, ARRAY[''songs'', ''verify-b'']))->>''ok''', c_pub)), 'truetrue');
  PERFORM pg_temp.check_eq('...links are songs,verify-b (idioms replaced away)',
    pg_temp.links(c_pub), 'songs,verify-b');
  PERFORM pg_temp.check_eq('retire verify-b',
    pg_temp.as_user(a, 'SELECT (public.set_topic_archived(''verify-b'', true))->>''ok'''), 'true');
  PERFORM pg_temp.check_eq('set_course_topics omitting the retired link: ok',
    pg_temp.as_user(tu, format('SELECT (public.set_course_topics(%L, ARRAY[''grammar'']))->>''ok''', c_pub)), 'true');
  PERFORM pg_temp.check_eq('...the retired link survives; songs (active, omitted) is gone',
    pg_temp.links(c_pub), 'grammar,verify-b');
  PERFORM pg_temp.check_eq('an empty set clears the active links only',
    pg_temp.as_user(tu, format('SELECT (public.set_course_topics(%L, ARRAY[]::text[]))->>''ok''', c_pub)) || '|' || pg_temp.links(c_pub),
    'true|verify-b');
  PERFORM pg_temp.check_eq('restoring the topic brings the link back into the filters (it never left the row)',
    pg_temp.as_user(a, 'SELECT (public.set_topic_archived(''verify-b'', false))->>''ok''') || '|' || pg_temp.links(c_pub),
    'true|verify-b');
  PERFORM pg_temp.check_eq('a topic with links cannot be deleted, even by postgres (FK RESTRICT)',
    (SELECT CASE WHEN EXISTS (
       SELECT 1 FROM pg_constraint WHERE conrelid = 'public.course_topics'::regclass AND contype = 'f'
         AND confrelid = 'public.topics'::regclass AND confdeltype = 'r' AND confupdtype = 'r') THEN 'restrict' ELSE 'other' END),
    'restrict');

  -- The importer's path: service_role only.
  PERFORM pg_temp.check_eq('service_role applies topics to a draft (importer path, positive control)',
    pg_temp.as_service(format('SELECT (public._apply_course_topics(%L, ARRAY[''movies'', ''travel'']))->>''ok''', c_draft)), 'true');
  PERFORM pg_temp.check_eq('...links are movies,travel',
    pg_temp.links(c_draft), 'movies,travel');
  PERFORM pg_temp.check_eq('service_role: unknown code refused',
    pg_temp.as_service(format('SELECT (public._apply_course_topics(%L, ARRAY[''nope'']))->>''error''', c_draft)), 'unknown_topic');

  -- 7. Reading links: courses' policies decide -------------------------------
  PERFORM pg_temp.check_eq('anon reads a published course''s links',
    pg_temp.as_anon(pg_temp.links_sql(c_pub)), 'verify-b');
  PERFORM pg_temp.check_eq('anon does not read a draft''s links',
    pg_temp.as_anon(pg_temp.links_sql(c_draft)), '');
  PERFORM pg_temp.check_eq('...though the draft has links (so the empty read is the policy, not an empty table)',
    pg_temp.links(c_draft), 'movies,travel');
  PERFORM pg_temp.check_eq('a plain signed-in user does not read the draft''s links',
    pg_temp.as_user(p, pg_temp.links_sql(c_draft)), '');
  PERFORM pg_temp.check_eq('the draft''s editor reads them (positive control)',
    pg_temp.as_user(tu, pg_temp.links_sql(c_draft)), 'movies,travel');
  PERFORM pg_temp.check_eq('an admin reads them',
    pg_temp.as_user(a, pg_temp.links_sql(c_draft)), 'movies,travel');

  -- 8. topics_admin_list -------------------------------------------------------
  PERFORM pg_temp.check_eq('topics_admin_list refused for a plain author (42501)',
    pg_temp.as_user(tu, 'SELECT count(*)::text FROM public.topics_admin_list()'), 'ERR:42501');
  PERFORM pg_temp.check_eq('topics_admin_list refused for a lapsed seat with the switch (42501)',
    pg_temp.as_user(tl, 'SELECT count(*)::text FROM public.topics_admin_list()'), 'ERR:42501');
  PERFORM pg_temp.check_eq('topics_admin_list: every topic, with draft links counted (manager)',
    pg_temp.as_user(tm, 'SELECT count(*)::text || '':'' || string_agg(code || ''='' || course_count::text, '','' ORDER BY code) FILTER (WHERE code IN (''movies'', ''travel'', ''verify-b'')) FROM public.topics_admin_list()'),
    (SELECT count(*)::text FROM topics) || ':movies='
      || (SELECT count(*)::text FROM course_topics WHERE topic_code = 'movies') || ',travel='
      || (SELECT count(*)::text FROM course_topics WHERE topic_code = 'travel') || ',verify-b=1');
  PERFORM pg_temp.check_eq('...and the counts include the draft (movies counts c_draft)',
    (SELECT (count(*) >= 1)::text FROM course_topics WHERE topic_code = 'movies' AND course_id = c_draft), 'true');

  -- 9. Deleting a course removes its links -------------------------------------
  PERFORM pg_temp.check_eq('before: c_draft has 2 links',
    (SELECT count(*)::text FROM course_topics WHERE course_id = c_draft), '2');
  DELETE FROM courses WHERE id = c_draft;
  PERFORM pg_temp.check_eq('after deleting the course: 0 links',
    (SELECT count(*)::text FROM course_topics WHERE course_id = c_draft), '0');
  PERFORM pg_temp.check_eq('...the other courses'' links are untouched',
    pg_temp.links(c_pub) || '|' || pg_temp.links(c_other), 'verify-b|travel');

  RAISE NOTICE 'CNT-020 PASS: 116 full protocol';
END;
$$;

ROLLBACK;
