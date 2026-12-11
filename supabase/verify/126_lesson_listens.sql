-- ============================================================
-- supabase/verify/126_lesson_listens.sql
--
-- Full protocol for migration 126 (PROG-026, docs/decisions/0310). NOT a
-- migration: run as postgres, after 126 is applied. Seeds its own data and
-- ROLLS BACK. A failed assertion aborts with "PASS-126 FAIL: ...". Every
-- denial is paired with a positive control proving the cell succeeds for the
-- caller who should.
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

-- 'ok' | 'ok:already' | the error code
CREATE FUNCTION pg_temp.res(p_user UUID, p_call TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE t TEXT := pg_temp.run_as(p_user, 'SELECT public.' || p_call || '::text'); v JSONB;
BEGIN
  IF t LIKE 'ERR:%' THEN RETURN t; END IF;
  v := t::jsonb;
  RETURN CASE WHEN v->>'ok' = 'true' THEN 'ok' || CASE WHEN v->>'already' = 'true' THEN ':already' ELSE '' END
              ELSE v->>'error' END;
END;
$$;

CREATE FUNCTION pg_temp.listen(p_user UUID, p_version UUID, p_block TEXT)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.res(p_user, format('record_lesson_listen(%L, %L)', p_version, p_block));
$$;

-- Rows in lesson_listens for (user, version), read as postgres: 'block:source,...' or 'none'.
CREATE FUNCTION pg_temp.rows(p_user UUID, p_version UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(block_id || ':' || source, ',' ORDER BY block_id), 'none')
  FROM lesson_listens WHERE user_id = p_user AND lesson_version_id = p_version;
$$;

CREATE FUNCTION pg_temp.check_eq(p_label TEXT, p_got TEXT, p_want TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE '% -> got % (want %)', p_label, p_got, p_want;
  UPDATE pg_temp.tally SET cells = cells + 1;
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'PASS-126 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- Two clips (a1, a2), a paragraph (t1) and an exercise (p1). A second
-- document, for a later version, has one clip (b1).
CREATE FUNCTION pg_temp.doc_mixed() RETURNS JSONB LANGUAGE sql AS $$
  SELECT '[{"id":"t1","kind":"theory","type":"paragraph"},
           {"id":"a1","kind":"theory","type":"audio","url":"https://x.test/a1.mp3"},
           {"id":"p1","kind":"practice","type":"selection","payload":{}},
           {"id":"a2","kind":"theory","type":"audio","url":"https://x.test/a2.mp3"}]'::jsonb;
$$;
CREATE FUNCTION pg_temp.doc_one() RETURNS JSONB LANGUAGE sql AS $$
  SELECT '[{"id":"b1","kind":"theory","type":"audio","url":"https://x.test/b1.mp3"}]'::jsonb;
$$;

-- A published lesson with the given document; returns {lesson, version}.
-- Publishes by a direct UPDATE (not publish_lesson), so the audio count is
-- still the column default here: section 4 shows publish_lesson setting it.
CREATE FUNCTION pg_temp.lesson(p_course UUID, p_ord INTEGER, p_level TEXT, p_doc JSONB)
RETURNS UUID[] LANGUAGE plpgsql AS $$
DECLARE l UUID; v UUID;
BEGIN
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level)
  VALUES (p_course, p_ord, 'L' || p_ord, 'l' || p_ord, p_level) RETURNING id INTO l;
  INSERT INTO lesson_versions (lesson_id, document, source) VALUES (l, p_doc, 'editor') RETURNING id INTO v;
  UPDATE lessons SET published_version_id = v WHERE id = l;
  RETURN ARRAY[l, v];
END;
$$;

DO $$
DECLARE
  adm UUID := gen_random_uuid();  -- admin: the editor who publishes
  u   UUID := gen_random_uuid();  -- the learner
  w   UUID := gen_random_uuid();  -- another learner (RLS and delete controls)
  b   UUID := gen_random_uuid();  -- a buyer of the course
  c UUID; free UUID[]; paid UUID[]; v_old UUID; v_new UUID;
  tok TEXT; j JSONB;
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT x.id, 'authenticated', 'authenticated', x.tag || '-' || x.id || '@verify.test'
  FROM (VALUES (adm,'adm'),(u,'u'),(w,'w'),(b,'b')) x(id, tag);
  UPDATE profiles SET role = 'admin' WHERE id = adm;

  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v126', 'Listens', 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO c;
  free := pg_temp.lesson(c, 1, 'anyone', pg_temp.doc_mixed());
  paid := pg_temp.lesson(c, 2, 'entitled', pg_temp.doc_mixed());
  INSERT INTO course_entitlements (user_id, course_id, source, source_ref) VALUES (b, c, 'purchase', 'p126');

  PERFORM pg_temp.check_eq('seed: 2 published lessons, 1 entitlement, 0 listens for these users',
    (SELECT count(*) FROM lessons WHERE course_id = c AND published_version_id IS NOT NULL)::text
    || '/' || (SELECT count(*) FROM course_entitlements WHERE user_id = b)::text
    || '/' || (SELECT count(*) FROM lesson_listens WHERE user_id IN (adm, u, w, b))::text, '2/1/0');

  -- ── 0. Grants and RLS ─────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('lesson_listens privileges held by app roles',
    (SELECT string_agg(grantee || ':' || privilege_type, ',' ORDER BY grantee, privilege_type)
       FROM information_schema.role_table_grants
      WHERE table_schema = 'public' AND table_name = 'lesson_listens' AND grantee IN ('anon', 'authenticated', 'PUBLIC')),
    'authenticated:SELECT');
  PERFORM pg_temp.check_eq('RLS is on', (SELECT relrowsecurity::text FROM pg_class WHERE oid = 'lesson_listens'::regclass), 'true');
  PERFORM pg_temp.check_eq('record_lesson_listen: anon / authenticated may execute',
    has_function_privilege('anon', 'record_lesson_listen(uuid, text)', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', 'record_lesson_listen(uuid, text)', 'EXECUTE')::text, 'false/true');
  PERFORM pg_temp.check_eq('_audio_block_ids: anon / authenticated may execute',
    has_function_privilege('anon', '_audio_block_ids(jsonb)', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', '_audio_block_ids(jsonb)', 'EXECUTE')::text, 'false/false');
  PERFORM pg_temp.check_eq('_audio_block_ids reads clips only, in a document and a non-array',
    (SELECT string_agg(x, ',' ORDER BY x) FROM _audio_block_ids(pg_temp.doc_mixed()) x) || '/' ||
    (SELECT count(*)::text FROM _audio_block_ids('{"id":"a1","kind":"theory","type":"audio"}'::jsonb)), 'a1,a2/0');

  -- ── 1. record_lesson_listen ───────────────────────────────────────────────
  PERFORM pg_temp.check_eq('anon records a listen', pg_temp.listen(NULL, free[2], 'a1'), 'ERR:42501');
  PERFORM pg_temp.check_eq('...u records the same clip (control)', pg_temp.listen(u, free[2], 'a1'), 'ok');
  PERFORM pg_temp.check_eq('...stored once, as played', pg_temp.rows(u, free[2]), 'a1:played');
  PERFORM pg_temp.check_eq('the same listen again', pg_temp.listen(u, free[2], 'a1'), 'ok:already');
  PERFORM pg_temp.check_eq('...still one row', pg_temp.rows(u, free[2]), 'a1:played');

  PERFORM pg_temp.check_eq('a paragraph block', pg_temp.listen(u, free[2], 't1'), 'not_audio');
  PERFORM pg_temp.check_eq('an exercise block', pg_temp.listen(u, free[2], 'p1'), 'not_audio');
  PERFORM pg_temp.check_eq('a block the document does not hold', pg_temp.listen(u, free[2], 'zz'), 'not_audio');
  PERFORM pg_temp.check_eq('a NULL block', pg_temp.res(u, format('record_lesson_listen(%L, NULL)', free[2])), 'not_audio');
  PERFORM pg_temp.check_eq('...the other clip of the same version (control)', pg_temp.listen(u, free[2], 'a2'), 'ok');

  -- A clip of a LATER version is not a clip of the earlier one.
  -- created_at set apart: every row in this transaction shares now(), and
  -- publish_lesson takes the latest version by created_at.
  INSERT INTO lesson_versions (lesson_id, document, source, created_at)
  VALUES (free[1], pg_temp.doc_one(), 'editor', now() + interval '1 minute') RETURNING id INTO v_new;
  PERFORM pg_temp.check_eq('b1 on the version that does not hold it', pg_temp.listen(u, free[2], 'b1'), 'not_audio');
  PERFORM pg_temp.check_eq('...b1 on its own version (control)', pg_temp.listen(u, v_new, 'b1'), 'ok');

  PERFORM pg_temp.check_eq('a paid lesson, u has no access', pg_temp.listen(u, paid[2], 'a1'), 'not_readable');
  PERFORM pg_temp.check_eq('...the buyer (control)', pg_temp.listen(b, paid[2], 'a1'), 'ok');
  PERFORM pg_temp.check_eq('an unknown version', pg_temp.listen(u, gen_random_uuid(), 'a1'), 'not_readable');
  PERFORM pg_temp.check_eq('u has no row on the paid lesson', pg_temp.rows(u, paid[2]), 'none');

  PERFORM pg_temp.check_eq('u inserts a row directly',
    pg_temp.run_as(u, format('INSERT INTO public.lesson_listens (user_id, lesson_version_id, block_id) VALUES (%L, %L, %L) RETURNING block_id', u, paid[2], 'a2')), 'ERR:42501');
  PERFORM pg_temp.check_eq('u deletes their row directly',
    pg_temp.run_as(u, format('WITH d AS (DELETE FROM public.lesson_listens WHERE user_id = %L RETURNING 1) SELECT count(*)::text FROM d', u)), 'ERR:42501');
  PERFORM pg_temp.check_eq('...u''s rows unchanged', pg_temp.rows(u, free[2]), 'a1:played,a2:played');

  -- A backfilled row is never upgraded to played.
  INSERT INTO lesson_listens (user_id, lesson_version_id, block_id, source) VALUES (w, free[2], 'a1', 'backfill');
  PERFORM pg_temp.check_eq('w listens to a clip that has a backfill row', pg_temp.listen(w, free[2], 'a1'), 'ok:already');
  PERFORM pg_temp.check_eq('...it stays backfill', pg_temp.rows(w, free[2]), 'a1:backfill');
  PERFORM pg_temp.check_eq('...a clip with no row is written as played (control)', pg_temp.listen(w, free[2], 'a2'), 'ok');
  PERFORM pg_temp.check_eq('...w''s rows', pg_temp.rows(w, free[2]), 'a1:backfill,a2:played');
  BEGIN
    INSERT INTO lesson_listens (user_id, lesson_version_id, block_id, source) VALUES (b, free[2], 'a1', 'guessed');
    PERFORM pg_temp.check_eq('a source outside the two is refused', 'inserted', 'refused');
  EXCEPTION WHEN check_violation THEN
    PERFORM pg_temp.check_eq('a source outside the two is refused', 'refused', 'refused');
  END;

  -- ── 2. Who reads what ─────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('u reads their own rows',
    pg_temp.run_as(u, 'SELECT count(*)::text FROM public.lesson_listens'), '3');
  PERFORM pg_temp.check_eq('w reads u''s rows',
    pg_temp.run_as(w, format('SELECT count(*)::text FROM public.lesson_listens WHERE user_id = %L', u)), '0');
  PERFORM pg_temp.check_eq('...w reads their own (control)',
    pg_temp.run_as(w, 'SELECT count(*)::text FROM public.lesson_listens'), '2');
  PERFORM pg_temp.check_eq('anon reads the table', pg_temp.run_as(NULL, 'SELECT count(*)::text FROM public.lesson_listens'), 'ERR:42501');

  -- ── 3. published_audio_count: the fill in the migration ──────────────────
  -- The seeded lessons were published by a direct UPDATE, so their count is
  -- the default 0; the migration's own UPDATE, run again, fills them.
  PERFORM pg_temp.check_eq('before the fill: free / paid',
    (SELECT published_audio_count::text FROM lessons WHERE id = free[1]) || '/' ||
    (SELECT published_audio_count::text FROM lessons WHERE id = paid[1]), '0/0');
  UPDATE lessons l
  SET published_audio_count = c2.n
  FROM (
    SELECT l2.id, (SELECT count(*)::INT FROM _audio_block_ids(v.document)) AS n
    FROM lessons l2
    JOIN lesson_versions v ON v.id = l2.published_version_id
  ) c2
  WHERE c2.id = l.id AND l.published_audio_count IS DISTINCT FROM c2.n;
  PERFORM pg_temp.check_eq('after the fill: free / paid',
    (SELECT published_audio_count::text FROM lessons WHERE id = free[1]) || '/' ||
    (SELECT published_audio_count::text FROM lessons WHERE id = paid[1]), '2/2');
  PERFORM pg_temp.check_eq('no published lesson anywhere disagrees with its document',
    (SELECT count(*)::text FROM lessons l JOIN lesson_versions v ON v.id = l.published_version_id
      WHERE l.published_audio_count <> (SELECT count(*) FROM _audio_block_ids(v.document))), '0');
  PERFORM pg_temp.check_eq('anon reads the column on a published lesson',
    pg_temp.run_as(NULL, format('SELECT published_audio_count::text FROM public.lessons WHERE id = %L', free[1])), '2');

  -- ── 4. publish_lesson sets it ─────────────────────────────────────────────
  v_old := free[2];
  PERFORM pg_temp.check_eq('a learner publishes',
    pg_temp.res(u, format('publish_lesson(%L, %L, 0)', free[1], v_new)), 'forbidden');
  PERFORM pg_temp.check_eq('...count unchanged', (SELECT published_audio_count::text FROM lessons WHERE id = free[1]), '2');
  j := pg_temp.run_as(adm, format('SELECT public.publish_lesson(%L, %L, 0)::text', free[1], v_new))::jsonb;
  PERFORM pg_temp.check_eq('the admin publishes the one-clip version (control): ok / audio_count / item_count',
    (j->>'ok') || '/' || (j->>'audio_count') || '/' || (j->>'item_count'), 'true/1/0');
  PERFORM pg_temp.check_eq('...the column follows: version / count',
    (SELECT (published_version_id = v_new)::text || '/' || published_audio_count::text FROM lessons WHERE id = free[1]), 'true/1');
  INSERT INTO lesson_versions (lesson_id, document, source, created_at)
  VALUES (free[1], '[{"id":"t1","kind":"theory","type":"paragraph"}]'::jsonb, 'editor', now() + interval '2 minutes')
  RETURNING id INTO v_new;
  PERFORM pg_temp.check_eq('a stale publish', pg_temp.res(adm, format('publish_lesson(%L, %L, 0)', free[1], v_old)), 'stale');
  PERFORM pg_temp.check_eq('...count unchanged by the refusal', (SELECT published_audio_count::text FROM lessons WHERE id = free[1]), '1');
  PERFORM pg_temp.check_eq('a version with no clip', pg_temp.res(adm, format('publish_lesson(%L, %L, 0)', free[1], v_new)), 'ok');
  PERFORM pg_temp.check_eq('...count 0', (SELECT published_audio_count::text FROM lessons WHERE id = free[1]), '0');
  PERFORM pg_temp.check_eq('a listen on the old version still records (any version, 0310 Decision 4)',
    pg_temp.listen(b, v_old, 'a2'), 'ok');

  -- ── 5. The claim path ─────────────────────────────────────────────────────
  tok := encode(sha256(convert_to('v126-' || u, 'UTF8')), 'hex');
  INSERT INTO pending_claims (token_hash, payload, expires_at) VALUES (tok, jsonb_build_array(
    jsonb_build_object('attempt_id', gen_random_uuid(), 'lesson_version_id', paid[2], 'block_id', 'p1', 'earned', 1, 'possible', 1),
    jsonb_build_object('kind', 'listen', 'lesson_version_id', paid[2], 'block_id', 'a1'),   -- good
    jsonb_build_object('kind', 'listen', 'lesson_version_id', paid[2], 'block_id', 'a1'),   -- duplicate
    jsonb_build_object('kind', 'listen', 'lesson_version_id', paid[2], 'block_id', 'p1'),   -- forged: an exercise
    jsonb_build_object('kind', 'listen', 'lesson_version_id', paid[2], 'block_id', 't1'),   -- forged: a paragraph
    jsonb_build_object('kind', 'listen', 'lesson_version_id', paid[2], 'block_id', 'b1'),   -- forged: another version's clip
    jsonb_build_object('kind', 'listen', 'lesson_version_id', paid[2]),                      -- no block
    jsonb_build_object('kind', 'listen', 'lesson_version_id', 'not-a-uuid', 'block_id', 'a1'),
    jsonb_build_object('kind', 'listen', 'lesson_version_id', gen_random_uuid(), 'block_id', 'a1'),
    '"a string"'::jsonb
  ), now() + interval '1 day');
  -- u cannot read the paid lesson: every listen on it is refused. The buyer
  -- claims a copy of the same payload (control).
  j := pg_temp.run_as(u, format('SELECT public.claim_pending_claim(%L)::text', tok))::jsonb;
  PERFORM pg_temp.check_eq('u claims a payload for a lesson u cannot read: ok / attempts / listens',
    (j->>'ok') || '/' || (j->'result'->>'inserted') || '/' || (j->>'listens'), 'true/0/0');
  PERFORM pg_temp.check_eq('...no listen landed for u', pg_temp.rows(u, paid[2]), 'none');

  INSERT INTO pending_claims (token_hash, payload, expires_at)
  SELECT encode(sha256(convert_to('v126-' || b, 'UTF8')), 'hex'), jsonb_build_array(
    jsonb_build_object('attempt_id', gen_random_uuid(), 'lesson_version_id', paid[2], 'block_id', 'p1', 'earned', 1, 'possible', 1),
    jsonb_build_object('kind', 'listen', 'lesson_version_id', paid[2], 'block_id', 'a2'),   -- good
    jsonb_build_object('kind', 'listen', 'lesson_version_id', paid[2], 'block_id', 'a2'),   -- duplicate
    jsonb_build_object('kind', 'listen', 'lesson_version_id', paid[2], 'block_id', 'p1'),   -- forged: an exercise
    jsonb_build_object('kind', 'listen', 'lesson_version_id', paid[2], 'block_id', 't1'),   -- forged: a paragraph
    jsonb_build_object('kind', 'listen', 'lesson_version_id', paid[2], 'block_id', 'b1'),   -- forged: another version's clip
    jsonb_build_object('kind', 'listen', 'lesson_version_id', paid[2]),
    jsonb_build_object('kind', 'listen', 'lesson_version_id', 'not-a-uuid', 'block_id', 'a1'),
    '"a string"'::jsonb
  ), now() + interval '1 day';
  j := pg_temp.run_as(b, format('SELECT public.claim_pending_claim(%L)::text',
         encode(sha256(convert_to('v126-' || b, 'UTF8')), 'hex')))::jsonb;
  PERFORM pg_temp.check_eq('the buyer claims (control): ok / attempts / listens',
    (j->>'ok') || '/' || (j->'result'->>'inserted') || '/' || (j->>'listens'), 'true/1/1');
  PERFORM pg_temp.check_eq('...exactly the clips: a1 from section 1, a2 from the claim, nothing forged',
    pg_temp.rows(b, paid[2]), 'a1:played,a2:played');
  PERFORM pg_temp.check_eq('...a replay finds nothing',
    pg_temp.res(b, format('claim_pending_claim(%L)', encode(sha256(convert_to('v126-' || b, 'UTF8')), 'hex'))), 'not_found');

  -- An old-shape payload (attempts only) still claims as before.
  INSERT INTO pending_claims (token_hash, payload, expires_at)
  SELECT encode(sha256(convert_to('v126-old-' || w, 'UTF8')), 'hex'), jsonb_build_array(
    jsonb_build_object('attempt_id', gen_random_uuid(), 'lesson_version_id', free[2], 'block_id', 'p1', 'earned', 0, 'possible', 1)
  ), now() + interval '1 day';
  j := pg_temp.run_as(w, format('SELECT public.claim_pending_claim(%L)::text',
         encode(sha256(convert_to('v126-old-' || w, 'UTF8')), 'hex')))::jsonb;
  PERFORM pg_temp.check_eq('an attempts-only payload: ok / attempts / listens',
    (j->>'ok') || '/' || (j->'result'->>'inserted') || '/' || (j->>'listens'), 'true/1/0');

  -- ── 6. delete_my_account ──────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('before: u / w rows', (SELECT count(*) FROM lesson_listens WHERE user_id = u)::text || '/' ||
    (SELECT count(*) FROM lesson_listens WHERE user_id = w)::text, '3/2');
  PERFORM pg_temp.check_eq('u deletes their account', pg_temp.res(u, 'delete_my_account()'), 'ok');
  PERFORM pg_temp.check_eq('after: u / w rows (w is the control)', (SELECT count(*) FROM lesson_listens WHERE user_id = u)::text || '/' ||
    (SELECT count(*) FROM lesson_listens WHERE user_id = w)::text, '0/2');

  RAISE NOTICE 'PASS-126: % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
