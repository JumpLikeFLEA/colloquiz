-- ============================================================
-- supabase/verify/125_access_passes.sql
--
-- Full protocol for migration 125 (docs/decisions/0307). NOT a migration: run
-- as postgres, after 125 is applied. Seeds its own data and ROLLS BACK. A
-- failed assertion aborts with "PASS-125 FAIL: ...". Every denial is paired
-- with a positive control proving the cell succeeds for the caller who should.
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

-- The lesson's state for the caller, through the function the app reads.
CREATE FUNCTION pg_temp.st(p_user UUID, p_course UUID, p_lesson UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(pg_temp.run_as(p_user, format(
    'SELECT state || CASE WHEN opens_at IS NULL THEN '''' ELSE ''+date'' END FROM public.course_lesson_states(%L) WHERE lesson_id = %L',
    p_course, p_lesson)), 'no row');
$$;

-- How many of a version's rows the caller can read through RLS: the content itself.
CREATE FUNCTION pg_temp.reads(p_user UUID, p_version UUID)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT pg_temp.run_as(p_user, format('SELECT count(*)::text FROM public.lesson_versions WHERE id = %L', p_version));
$$;

CREATE FUNCTION pg_temp.check_eq(p_label TEXT, p_got TEXT, p_want TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE '% -> got % (want %)', p_label, p_got, p_want;
  UPDATE pg_temp.tally SET cells = cells + 1;
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'PASS-125 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

-- A published entitled lesson with a voice task; returns {lesson, version}.
CREATE FUNCTION pg_temp.lesson(p_course UUID, p_ord INTEGER, p_level TEXT, p_week INTEGER)
RETURNS UUID[] LANGUAGE plpgsql AS $$
DECLARE l UUID; v UUID;
BEGIN
  INSERT INTO lessons (course_id, ordinal, title, slug, access_level, week)
  VALUES (p_course, p_ord, 'L' || p_ord, 'l' || p_ord, p_level, p_week) RETURNING id INTO l;
  INSERT INTO lesson_versions (lesson_id, document, source)
  VALUES (l, '[{"id":"t1","kind":"theory","type":"paragraph"},{"id":"v1","kind":"task","type":"voice"}]'::jsonb, 'editor')
  RETURNING id INTO v;
  UPDATE lessons SET published_version_id = v WHERE id = l;
  RETURN ARRAY[l, v];
END;
$$;

DO $$
DECLARE
  adm UUID := gen_random_uuid();  -- admin
  h   UUID := gen_random_uuid();  -- gets a pass by email
  k   UUID := gen_random_uuid();  -- gets a pass by link
  n   UUID := gen_random_uuid();  -- never gets one (the "not everyone" control)
  b   UUID := gen_random_uuid();  -- a buyer: course_entitlements on every course but the late one
  e   UUID := gen_random_uuid();  -- a basic enrolee of the cohort run
  c_list UUID; c_unl UUID; c_draft UUID; c_coh UUID; c_late UUID; v_run UUID;
  free UUID[]; paid UUID[]; arch UUID[]; unl UUID[]; dr UUID[]; w1 UUID[]; w4 UUID[]; late UUID[];
  j JSONB; tok TEXT; tok2 TEXT; tok3 TEXT; v_pass UUID; v_pass_b UUID; v_before TEXT;
BEGIN
  INSERT INTO auth.users (id, aud, role, email)
  SELECT u, 'authenticated', 'authenticated', tag || '-' || u || '@verify.test'
  FROM (VALUES (adm,'adm'),(h,'H'),(k,'k'),(n,'n'),(b,'b'),(e,'e')) x(u, tag);
  UPDATE profiles SET role = 'admin' WHERE id = adm;

  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v125-list', 'Listed', 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO c_list;
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v125-unl', 'Unlisted', 'A2', 'published', 'self_paced', 's', 'c', false) RETURNING id INTO c_unl;
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v125-draft', 'Draft', 'A2', 'draft', 'self_paced', 's', 'c', true) RETURNING id INTO c_draft;
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v125-coh', 'Cohort', 'A2', 'published', 'cohort', 's', 'c', true) RETURNING id INTO c_coh;

  free := pg_temp.lesson(c_list, 1, 'anyone', NULL);
  paid := pg_temp.lesson(c_list, 2, 'entitled', NULL);
  arch := pg_temp.lesson(c_list, 3, 'entitled', NULL);
  UPDATE lessons SET archived_at = now() WHERE id = arch[1];
  unl  := pg_temp.lesson(c_unl, 1, 'entitled', NULL);
  dr   := pg_temp.lesson(c_draft, 1, 'entitled', NULL);
  w1   := pg_temp.lesson(c_coh, 1, 'entitled', 1);
  w4   := pg_temp.lesson(c_coh, 2, 'entitled', 4);
  INSERT INTO course_runs (course_id, starts_at, title) VALUES (c_coh, now() - interval '1 day', 'R') RETURNING id INTO v_run;
  INSERT INTO run_enrolments (run_id, user_id, tier) VALUES (v_run, e, 'basic');
  INSERT INTO course_entitlements (user_id, course_id, source, source_ref) VALUES
    (b, c_list, 'purchase', 'p1'), (b, c_unl, 'purchase', 'p2'), (b, c_draft, 'purchase', 'p3');

  PERFORM pg_temp.check_eq('seed: 7 published versions, 1 enrolment, 3 entitlements, 0 passes for these users',
    (SELECT count(*) FROM lessons WHERE course_id IN (c_list, c_unl, c_draft, c_coh) AND published_version_id IS NOT NULL)::text
    || '/' || (SELECT count(*) FROM run_enrolments WHERE run_id = v_run)::text
    || '/' || (SELECT count(*) FROM course_entitlements WHERE user_id = b)::text
    || '/' || (SELECT count(*) FROM access_passes WHERE user_id IN (adm, h, k, n, b, e))::text, '7/1/3/0');

  -- ── 0. Grants ───────────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('no app role holds any privilege on access_passes',
    (SELECT count(*)::text FROM information_schema.role_table_grants
      WHERE table_schema = 'public' AND table_name = 'access_passes' AND grantee IN ('anon', 'authenticated', 'PUBLIC')), '0');
  PERFORM pg_temp.check_eq('RLS is on', (SELECT relrowsecurity::text FROM pg_class WHERE oid = 'access_passes'::regclass), 'true');
  PERFORM pg_temp.check_eq('a user reads the table directly', pg_temp.run_as(h, 'SELECT count(*)::text FROM public.access_passes'), 'ERR:42501');
  PERFORM pg_temp.check_eq('a user writes themselves a pass',
    pg_temp.run_as(n, format('INSERT INTO public.access_passes (user_id, claimed_at) VALUES (%L, now()) RETURNING id::text', n)), 'ERR:42501');
  PERFORM pg_temp.check_eq('functions anon may execute', (SELECT string_agg(proname, ',' ORDER BY proname) FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace AND proname ~ 'access_pass' AND has_function_privilege('anon', oid, 'EXECUTE')),
    'access_pass_preview');
  PERFORM pg_temp.check_eq('functions authenticated may execute', (SELECT string_agg(proname, ',' ORDER BY proname) FROM pg_proc
      WHERE pronamespace = 'public'::regnamespace AND proname ~ 'access_pass' AND has_function_privilege('authenticated', oid, 'EXECUTE')),
    'access_pass_preview,access_passes_list,claim_access_pass,create_access_pass_link,grant_access_pass,my_access_passes_export,revoke_access_pass');
  PERFORM pg_temp.check_eq('_lesson_access_at still has no app grant',
    pg_temp.run_as(n, format('SELECT state FROM public._lesson_access_at(%L, %L, now())', paid[1], h)), 'ERR:42501');

  -- ── 1. Before any pass ──────────────────────────────────────────────────
  v_before := pg_temp.st(NULL, c_list, free[1]) || '/' || pg_temp.st(NULL, c_list, paid[1]) || '/' || pg_temp.st(h, c_list, paid[1])
    || '/' || pg_temp.st(n, c_list, paid[1]) || '/' || pg_temp.st(b, c_list, paid[1]) || '/' || pg_temp.st(e, c_coh, w1[1]) || '/' || pg_temp.st(e, c_coh, w4[1]);
  PERFORM pg_temp.check_eq('before: anon free / anon paid / h / n / buyer / enrolee week 1 / enrolee week 4', v_before,
    'open/needs_entitlement/needs_entitlement/needs_entitlement/open/open/scheduled+date');
  PERFORM pg_temp.check_eq('before: content of the paid lesson, h / buyer', pg_temp.reads(h, paid[2]) || '/' || pg_temp.reads(b, paid[2]), '0/1');

  -- ── 2. Who may grant ────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('a learner grants a pass', pg_temp.res(n, format('grant_access_pass(%L)', 'n-' || n || '@verify.test')), 'forbidden');
  PERFORM pg_temp.check_eq('a learner makes a link', pg_temp.res(n, 'create_access_pass_link()'), 'forbidden');
  PERFORM pg_temp.check_eq('a learner lists passes', pg_temp.run_as(n, 'SELECT count(*)::text FROM public.access_passes_list()'), 'ERR:42501');
  PERFORM pg_temp.check_eq('anon grants', pg_temp.res(NULL, format('grant_access_pass(%L)', 'x@verify.test')), 'ERR:42501');
  PERFORM pg_temp.check_eq('anon makes a link', pg_temp.res(NULL, 'create_access_pass_link()'), 'ERR:42501');
  PERFORM pg_temp.check_eq('...and n still has none', pg_temp.st(n, c_list, paid[1]), 'needs_entitlement');

  -- ── 3. By email ─────────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('admin: unknown email', pg_temp.res(adm, format('grant_access_pass(%L)', 'nobody-' || h || '@verify.test')), 'user_not_found');
  PERFORM pg_temp.check_eq('admin: blank email', pg_temp.res(adm, format('grant_access_pass(%L)', '  ')), 'invalid_email');
  PERFORM pg_temp.check_eq('admin: note too long', pg_temp.res(adm, format('grant_access_pass(%L, %L)', 'x@verify.test', repeat('x', 201))), 'invalid_note');
  PERFORM pg_temp.check_eq('admin grants h by email, other case and spaces',
    pg_temp.res(adm, format('grant_access_pass(%L, %L)', ' h-' || upper(h::text) || '@VERIFY.test ', 'Tester')), 'ok');
  PERFORM pg_temp.check_eq('a second grant for h', pg_temp.res(adm, format('grant_access_pass(%L)', 'h-' || h || '@verify.test')), 'already_has_pass');

  -- ── 4. What it opens, and for whom ──────────────────────────────────────
  PERFORM pg_temp.check_eq('paid lesson: h / n / anon',
    pg_temp.st(h, c_list, paid[1]) || '/' || pg_temp.st(n, c_list, paid[1]) || '/' || pg_temp.st(NULL, c_list, paid[1]),
    'open/needs_entitlement/needs_entitlement');
  PERFORM pg_temp.check_eq('its content through RLS: h / n / anon',
    pg_temp.reads(h, paid[2]) || '/' || pg_temp.reads(n, paid[2]) || '/' || pg_temp.reads(NULL, paid[2]), '1/0/0');
  PERFORM pg_temp.check_eq('voice upload on the cohort course: h / n',
    pg_temp.run_as(h, format('SELECT public.can_send_self_paced_voice(%L)::text', c_coh)) || '/' ||
    pg_temp.run_as(n, format('SELECT public.can_send_self_paced_voice(%L)::text', c_coh)), 'true/false');
  PERFORM pg_temp.check_eq('cohort week 1 and 4: h', pg_temp.st(h, c_coh, w1[1]) || '/' || pg_temp.st(h, c_coh, w4[1]), 'open/open');
  PERFORM pg_temp.check_eq('cohort week 4: the enrolee still waits, n is closed',
    pg_temp.st(e, c_coh, w4[1]) || '/' || pg_temp.st(n, c_coh, w4[1]), 'scheduled+date/needs_entitlement');
  PERFORM pg_temp.check_eq('a pass shows no calls', pg_temp.run_as(h, format('SELECT count(*)::text FROM public.course_calls(%L)', c_coh)), '0');
  PERFORM pg_temp.check_eq('unlisted course: h / the buyer', pg_temp.st(h, c_unl, unl[1]) || '/' || pg_temp.st(b, c_unl, unl[1]), 'needs_entitlement/open');
  PERFORM pg_temp.check_eq('unlisted content: h / the buyer', pg_temp.reads(h, unl[2]) || '/' || pg_temp.reads(b, unl[2]), '0/1');
  PERFORM pg_temp.check_eq('unpublished course: h / the buyer', pg_temp.st(h, c_draft, dr[1]) || '/' || pg_temp.st(b, c_draft, dr[1]), 'no row/open');
  PERFORM pg_temp.check_eq('unpublished content: h / the buyer', pg_temp.reads(h, dr[2]) || '/' || pg_temp.reads(b, dr[2]), '0/1');
  PERFORM pg_temp.check_eq('archived lesson: h / the buyer', pg_temp.st(h, c_list, arch[1]) || '/' || pg_temp.st(b, c_list, arch[1]), 'no row/open');
  PERFORM pg_temp.check_eq('has_course_entitlement is not widened: h / the buyer',
    pg_temp.run_as(h, format('SELECT public.has_course_entitlement(%L)::text', c_list)) || '/' ||
    pg_temp.run_as(b, format('SELECT public.has_course_entitlement(%L)::text', c_list)), 'false/true');

  -- A course added to the catalogue after the pass, then taken out of it.
  INSERT INTO courses (slug, title, level, status, format, subtitle, cover_image_url, listed)
  VALUES ('v125-late', 'Late', 'A2', 'published', 'self_paced', 's', 'c', true) RETURNING id INTO c_late;
  late := pg_temp.lesson(c_late, 1, 'entitled', NULL);
  PERFORM pg_temp.check_eq('a later course: h / n', pg_temp.st(h, c_late, late[1]) || '/' || pg_temp.st(n, c_late, late[1]), 'open/needs_entitlement');
  UPDATE courses SET listed = false WHERE id = c_late;
  PERFORM pg_temp.check_eq('...unlisted again: h', pg_temp.st(h, c_late, late[1]), 'needs_entitlement');

  -- ── 5. By link ──────────────────────────────────────────────────────────
  j := pg_temp.run_as(adm, format('SELECT public.create_access_pass_link(%L)::text', 'Reel'))::jsonb;
  tok := j->>'token'; v_pass := (j->>'pass_id')::uuid;
  PERFORM pg_temp.check_eq('admin makes a link: token shape, and only its hash is stored',
    (tok ~ '^[0-9a-f]{32}$')::text || '/' || (SELECT (token_hash <> tok AND token_hash ~ '^[0-9a-f]{64}$')::text FROM access_passes WHERE id = v_pass), 'true/true');
  PERFORM pg_temp.check_eq('preview: anon sees a state and no note',
    pg_temp.run_as(NULL, format('SELECT public.access_pass_preview(%L)::text', tok)), '{"state": "pending", "already_has_pass": false}');
  PERFORM pg_temp.check_eq('preview: unknown and malformed tokens',
    pg_temp.run_as(NULL, format('SELECT public.access_pass_preview(%L)->>''state''', repeat('0', 32))) || '/' ||
    pg_temp.run_as(NULL, format('SELECT public.access_pass_preview(%L)->>''state''', 'x')), 'not_found/not_found');
  PERFORM pg_temp.check_eq('anon claims', pg_temp.res(NULL, format('claim_access_pass(%L)', tok)), 'ERR:42501');
  PERFORM pg_temp.check_eq('h, who has a pass, does not spend the link', pg_temp.res(h, format('claim_access_pass(%L)', tok)), 'already_has_pass');
  PERFORM pg_temp.check_eq('...it is still pending', pg_temp.run_as(k, format('SELECT public.access_pass_preview(%L)->>''state''', tok)), 'pending');
  PERFORM pg_temp.check_eq('k claims, then repeats', pg_temp.res(k, format('claim_access_pass(%L)', tok)) || '/' || pg_temp.res(k, format('claim_access_pass(%L)', tok)), 'ok/ok:already');
  PERFORM pg_temp.check_eq('n claims the same link', pg_temp.res(n, format('claim_access_pass(%L)', tok)), 'used');
  PERFORM pg_temp.check_eq('preview: k / n', pg_temp.run_as(k, format('SELECT public.access_pass_preview(%L)->>''state''', tok)) || '/' ||
    pg_temp.run_as(n, format('SELECT public.access_pass_preview(%L)->>''state''', tok)), 'claimed_by_you/used');
  PERFORM pg_temp.check_eq('paid lesson: k / n', pg_temp.st(k, c_list, paid[1]) || '/' || pg_temp.st(n, c_list, paid[1]), 'open/needs_entitlement');

  tok2 := pg_temp.run_as(adm, 'SELECT public.create_access_pass_link()->>''token''');
  UPDATE access_passes SET link_expires_at = now() - interval '1 second' WHERE token_hash = _run_invite_token_hash(tok2);
  PERFORM pg_temp.check_eq('n claims an expired link', pg_temp.res(n, format('claim_access_pass(%L)', tok2)), 'expired');
  tok3 := pg_temp.run_as(adm, 'SELECT public.create_access_pass_link()->>''token''');
  PERFORM pg_temp.check_eq('admin cancels an unclaimed link',
    pg_temp.res(adm, format('revoke_access_pass(%L)', (SELECT id FROM access_passes WHERE token_hash = _run_invite_token_hash(tok3)))), 'ok');
  PERFORM pg_temp.check_eq('n claims a cancelled link', pg_temp.res(n, format('claim_access_pass(%L)', tok3)), 'revoked');
  PERFORM pg_temp.check_eq('n claims rubbish', pg_temp.res(n, 'claim_access_pass(''x'')'), 'not_found');
  PERFORM pg_temp.check_eq('...n is still closed', pg_temp.st(n, c_list, paid[1]), 'needs_entitlement');

  -- ── 6. The list ─────────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('the admin''s list: these four rows',
    pg_temp.run_as(adm, format($q$ SELECT string_agg(via || ':' || state || ':' || COALESCE(note, '-') || ':' || (contact IS NOT NULL)::text, ' ' ORDER BY via, state, note)
      FROM public.access_passes_list() WHERE pass_id IN (SELECT unnest(%L::uuid[])) $q$,
      (SELECT array_agg(id) FROM access_passes WHERE user_id IN (h, k) OR token_hash IN (_run_invite_token_hash(tok2), _run_invite_token_hash(tok3))))),
    'email:active:Tester:true link:active:Reel:true link:expired:-:false link:revoked:-:false');

  -- ── 7. Revoke ───────────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('a learner revokes k''s pass', pg_temp.res(n, format('revoke_access_pass(%L)', v_pass)), 'forbidden');
  PERFORM pg_temp.check_eq('k revokes their own', pg_temp.res(k, format('revoke_access_pass(%L)', v_pass)), 'forbidden');
  PERFORM pg_temp.check_eq('...k is still open', pg_temp.st(k, c_list, paid[1]), 'open');
  PERFORM pg_temp.check_eq('admin revokes an unknown id', pg_temp.res(adm, format('revoke_access_pass(%L)', gen_random_uuid())), 'pass_not_found');
  PERFORM pg_temp.check_eq('admin revokes k''s', pg_temp.res(adm, format('revoke_access_pass(%L)', v_pass)), 'ok');
  PERFORM pg_temp.check_eq('paid, its content, cohort week 4: k', pg_temp.st(k, c_list, paid[1]) || '/' || pg_temp.reads(k, paid[2]) || '/' || pg_temp.st(k, c_coh, w4[1]),
    'needs_entitlement/0/needs_entitlement');
  PERFORM pg_temp.check_eq('...the free lesson stays open, and h keeps theirs', pg_temp.st(k, c_list, free[1]) || '/' || pg_temp.st(h, c_list, paid[1]), 'open/open');
  PERFORM pg_temp.check_eq('k cannot reuse the revoked link', pg_temp.res(k, format('claim_access_pass(%L)', tok)), 'revoked');
  PERFORM pg_temp.check_eq('admin grants k again', pg_temp.res(adm, format('grant_access_pass(%L)', 'k-' || k || '@verify.test')) || '/' || pg_temp.st(k, c_list, paid[1]), 'ok/open');

  -- A revoked pass never touches a purchase.
  -- Two statements: the id lookup must see the row the grant wrote.
  PERFORM pg_temp.check_eq('b, a buyer, is given a pass', pg_temp.res(adm, format('grant_access_pass(%L)', 'b-' || b || '@verify.test')), 'ok');
  SELECT id INTO v_pass_b FROM access_passes WHERE user_id = b;
  PERFORM pg_temp.check_eq('...revoked, and b still has what they bought',
    pg_temp.res(adm, format('revoke_access_pass(%L)', v_pass_b)) || '/' || pg_temp.st(b, c_list, paid[1]), 'ok/open');

  -- ── 8. Purge, export, deletion ──────────────────────────────────────────
  UPDATE access_passes SET link_expires_at = now() - interval '31 days' WHERE token_hash = _run_invite_token_hash(tok2);
  UPDATE access_passes SET link_expires_at = now() - interval '31 days' WHERE id = v_pass;
  PERFORM purge_unclaimed_access_passes();
  PERFORM pg_temp.check_eq('purge: the long-expired unclaimed link goes; k''s claimed one and the freshly cancelled one stay',
    (SELECT count(*) FROM access_passes WHERE token_hash = _run_invite_token_hash(tok2))::text || '/' ||
    (SELECT count(*) FROM access_passes WHERE id = v_pass)::text || '/' ||
    (SELECT count(*) FROM access_passes WHERE token_hash = _run_invite_token_hash(tok3))::text, '0/1/1');
  PERFORM pg_temp.check_eq('export: h own row / k own two / n none',
    pg_temp.run_as(h, 'SELECT string_agg(via || '':'' || note, '','') FROM public.my_access_passes_export()') || '/' ||
    pg_temp.run_as(k, 'SELECT count(*)::text FROM public.my_access_passes_export()') || '/' ||
    pg_temp.run_as(n, 'SELECT count(*)::text FROM public.my_access_passes_export()'), 'email:Tester/2/0');
  PERFORM pg_temp.check_eq('delete_my_account by k', pg_temp.run_as(k, 'SELECT public.delete_my_account()->>''ok'''), 'true');
  PERFORM pg_temp.check_eq('...k''s passes are gone, h''s stays',
    (SELECT count(*) FROM access_passes WHERE user_id = k)::text || '/' || (SELECT count(*) FROM access_passes WHERE user_id = h)::text, '0/1');
  PERFORM pg_temp.check_eq('a deleted account is not granted a pass', pg_temp.res(adm, format('grant_access_pass(%L)', 'k-' || k || '@verify.test')), 'user_not_found');

  -- ── 9. Nobody else moved ────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('after: everyone without a pass is where they began (h now open)',
    pg_temp.st(NULL, c_list, free[1]) || '/' || pg_temp.st(NULL, c_list, paid[1]) || '/' || pg_temp.st(h, c_list, paid[1])
    || '/' || pg_temp.st(n, c_list, paid[1]) || '/' || pg_temp.st(b, c_list, paid[1]) || '/' || pg_temp.st(e, c_coh, w1[1]) || '/' || pg_temp.st(e, c_coh, w4[1]),
    'open/needs_entitlement/open/needs_entitlement/open/open/scheduled+date');

  RAISE NOTICE 'PASS-125 PASS: 125 full protocol, % cells', (SELECT cells FROM pg_temp.tally);
END;
$$;

ROLLBACK;
