-- ============================================================
-- supabase/verify/142_notebook_own_notes_closed.sql
--
-- Full protocol for migration 142 (VOC-006, docs/decisions/0332 section 4.1, 0340; needs
-- everything through 142). NOT a migration: run after 142 is applied, as postgres. Seeds its own
-- data and ROLLS BACK. A failed assertion aborts with "VOC-006 FAIL: ...". Every denial has its
-- positive control beside it:
--   - authenticated and anon have no EXECUTE on notebook_add_note / notebook_edit_note; the
--     service role still has it, and still adds and edits an own note for a learner;
--   - a learner's call to either is refused with 42501, while the same learner, in the same
--     session shape, saves a word through vocab_add and edits it through vocab_edit;
--   - the rest of the notebook still works for the learner: my_notebook reads the own note the
--     service role wrote, and notebook_delete_entry deletes it.
-- ============================================================
BEGIN;

CREATE FUNCTION pg_temp.as_role(p_role TEXT, p_user UUID, p_sql TEXT)
RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE v TEXT;
BEGIN
  PERFORM set_config('request.jwt.claims', json_strip_nulls(json_build_object('sub', p_user, 'role', p_role))::text, true);
  PERFORM set_config('role', p_role, true);
  EXECUTE p_sql INTO v;
  PERFORM set_config('role', 'postgres', true);
  RETURN v;
EXCEPTION WHEN OTHERS THEN
  PERFORM set_config('role', 'postgres', true);
  RETURN 'ERR:' || SQLSTATE;
END;
$$;

CREATE FUNCTION pg_temp.as_user(p_user UUID, p_sql TEXT)
RETURNS TEXT LANGUAGE sql AS $$ SELECT pg_temp.as_role('authenticated', p_user, p_sql) $$;

CREATE TEMP TABLE pg_temp.tally (n INTEGER NOT NULL);
INSERT INTO pg_temp.tally VALUES (0);

CREATE FUNCTION pg_temp.check_eq(p_label TEXT, p_got TEXT, p_want TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  UPDATE pg_temp.tally SET n = n + 1;
  RAISE NOTICE '% -> got % (want %)', p_label, p_got, p_want;
  IF p_got IS DISTINCT FROM p_want THEN
    RAISE EXCEPTION 'VOC-006 FAIL: % (got %, want %)', p_label, p_got, p_want;
  END IF;
END;
$$;

DO $$
DECLARE
  a UUID := gen_random_uuid();
  v_own UUID;
  v_word UUID;
BEGIN
  -- ── 1. The grants ───────────────────────────────────────────────────────
  PERFORM pg_temp.check_eq('notebook_add_note: authenticated / anon / service_role [positive control]',
    has_function_privilege('authenticated', 'public.notebook_add_note(text,text,uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('anon', 'public.notebook_add_note(text,text,uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('service_role', 'public.notebook_add_note(text,text,uuid)', 'EXECUTE')::text, 'false/false/true');
  PERFORM pg_temp.check_eq('notebook_edit_note: authenticated / anon / service_role [positive control]',
    has_function_privilege('authenticated', 'public.notebook_edit_note(uuid,text,text)', 'EXECUTE')::text || '/' ||
    has_function_privilege('anon', 'public.notebook_edit_note(uuid,text,text)', 'EXECUTE')::text || '/' ||
    has_function_privilege('service_role', 'public.notebook_edit_note(uuid,text,text)', 'EXECUTE')::text, 'false/false/true');
  PERFORM pg_temp.check_eq('unchanged for authenticated: vocab_add / vocab_edit / notebook_delete_entry / my_notebook',
    has_function_privilege('authenticated', 'public.vocab_add(text,text,uuid,uuid,text)', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', 'public.vocab_edit(uuid,text,text,text)', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', 'public.notebook_delete_entry(uuid)', 'EXECUTE')::text || '/' ||
    has_function_privilege('authenticated', 'public.my_notebook()', 'EXECUTE')::text, 'true/true/true/true');

  -- ── 2. The calls ────────────────────────────────────────────────────────
  INSERT INTO auth.users (id, aud, role, email) VALUES (a, 'authenticated', 'authenticated', 'v142-' || a || '@verify.test');

  PERFORM pg_temp.check_eq('the service role adds an own note for the learner [positive control]',
    pg_temp.as_role('service_role', a, $q$ SELECT public.notebook_add_note('kept by the service role', 'a note')->>'ok' $q$), 'true');
  SELECT id INTO v_own FROM notebook_entries WHERE user_id = a AND kind = 'own';
  PERFORM pg_temp.check_eq('the service role edits it [positive control]',
    pg_temp.as_role('service_role', a, format($q$ SELECT public.notebook_edit_note(%L, 'edited by the service role')->>'ok' $q$, v_own)), 'true');

  PERFORM pg_temp.check_eq('the learner cannot add an own note',
    pg_temp.as_user(a, $q$ SELECT public.notebook_add_note('a new own note')->>'ok' $q$), 'ERR:42501');
  PERFORM pg_temp.check_eq('the learner cannot edit their own note',
    pg_temp.as_user(a, format($q$ SELECT public.notebook_edit_note(%L, 'hacked')->>'ok' $q$, v_own)), 'ERR:42501');
  PERFORM pg_temp.check_eq('nothing written by the refused calls: one own row, still the service role''s text',
    (SELECT count(*) || '/' || max(phrase) FROM notebook_entries WHERE user_id = a AND kind = 'own'), '1/edited by the service role');
  PERFORM pg_temp.check_eq('anon cannot add one either',
    pg_temp.as_role('anon', NULL, $q$ SELECT public.notebook_add_note('anon')->>'ok' $q$), 'ERR:42501');

  PERFORM pg_temp.check_eq('the same learner saves a word through vocab_add [positive control]',
    pg_temp.as_user(a, $q$ SELECT public.vocab_add('put things off', NULL, NULL, NULL, 'mine')->>'ok' $q$), 'true');
  SELECT id INTO v_word FROM vocab_words WHERE user_id = a;
  PERFORM pg_temp.check_eq('and edits it through vocab_edit [positive control]',
    pg_temp.as_user(a, format($q$ SELECT public.vocab_edit(%L, 'put it off', NULL, 'mine')->>'ok' $q$, v_word)), 'true');

  PERFORM pg_temp.check_eq('my_notebook still reads the own note for the learner',
    pg_temp.as_user(a, $q$ SELECT count(*)::text FROM jsonb_array_elements(public.my_notebook()->'entries') x WHERE x->>'kind' = 'own' $q$), '1');
  -- Two statements: a count in the same expression would read the snapshot taken before the delete.
  PERFORM pg_temp.check_eq('notebook_delete_entry still deletes it',
    pg_temp.as_user(a, format($q$ SELECT public.notebook_delete_entry(%L)->>'ok' $q$, v_own)), 'true');
  PERFORM pg_temp.check_eq('and the row is gone',
    (SELECT count(*)::text FROM notebook_entries WHERE user_id = a), '0');

  RAISE NOTICE 'VOC-006 PASS: 142 full protocol (% asserted cells)', (SELECT t.n FROM pg_temp.tally t);
END;
$$;

ROLLBACK;
