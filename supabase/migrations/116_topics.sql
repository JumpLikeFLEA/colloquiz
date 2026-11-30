-- ============================================================
-- 116_topics.sql
--
-- CNT-020 (#353): topics as data (owner, 2026-11-30, docs/decisions/0271;
-- this migration's own choices: docs/decisions/0272). Courses carry topics the
-- landing catalogue filters by (SHELL-041). Adding, renaming, reordering or
-- retiring a topic is a row change through the RPCs below, never a migration.
-- The Studio page is AUTH-027, tagging a course is AUTH-028.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time
-- and again before commit:
--   latest migration before this one        -> 115_notebook_skip_off_task.sql
--   latest body of the account-delete RPC   -> 112_notebook.sql
-- delete_my_account is NOT re-emitted: neither new table has a user column,
-- and the new grant is a column on author_seats, whose whole row 082's erasure
-- already deletes.
-- Re-emitted: author_seats_list (102's body, one more output column, so the
-- function is dropped and created again).
-- REQUIRES: courses (041), is_admin, can_edit_course (029), author_seats and
-- _author_seat_active (082), _studio_can_write (083), learner_contact_label,
-- teacher_student_links (076), course_editors, author_seats.can_import (102).
--
-- ── 1. topics ───────────────────────────────────────────────────────────
-- code is the permanent key: shared links name it (?topic=songs). It has the
-- lesson-slug shape (lib/lessonSlug.ts LESSON_SLUG_RE), 2–40 characters, and
-- no RPC changes it. Labels are stored trimmed, 1–40 characters. position is
-- the order in the filters and in Studio; it is not UNIQUE, because
-- reorder_topics rewrites every row in one statement (0272 Decision 2).
-- archived_at retires a topic: it leaves the filters and the picker, its links
-- stay, so a restore brings everything back. A topic is never deleted (the FK
-- from course_topics is RESTRICT).
--
-- ── 2. course_topics ────────────────────────────────────────────────────
-- One row per (course, topic). A link table, not a text[] column: an array
-- element cannot carry a foreign key (0271 "Considered and not chosen").
-- Deleting a course deletes its links. No user column: account erasure has
-- nothing new to remove.
--
-- ── 3. Reads ────────────────────────────────────────────────────────────
-- topics: SELECT to anon and authenticated, every row; the vocabulary is
-- public and callers filter archived_at. course_topics: SELECT through an
-- EXISTS on courses, which is itself under RLS for the caller, so courses'
-- own policies ("published read", "editor read") decide whose links are
-- visible. Supabase's default privileges grant ALL on a new public table to
-- anon and authenticated, so both tables REVOKE ALL first (112's pattern).
-- No INSERT, UPDATE or DELETE grant: writes go only through the functions.
--
-- ── 4. The grant (102's precedent) ──────────────────────────────────────
-- author_seats.can_manage_topics, default FALSE. _can_manage_topics(user) =
-- is_admin OR (seat active AND can_manage_topics), REVOKEd from every app
-- role. can_manage_topics() is the caller's answer, for Studio pages.
-- set_author_seat_topics(user, on) is admin-only, 082's RPC shape.
--
-- ── 5. Topic RPCs ───────────────────────────────────────────────────────
-- Each refuses with {ok:false, error:'forbidden'} unless
-- _studio_can_write(caller) AND _can_manage_topics(caller): a lapsed seat with
-- the switch on is refused twice over. The call to _studio_can_write is
-- written out in each write RPC, not behind a helper, so 083's coverage guard
-- counts every one of them (0272 Decision 6). create_topic and reorder_topics lock
-- the table (SHARE ROW EXCLUSIVE) so two appends cannot take one position.
--
-- ── 6. Course topics ────────────────────────────────────────────────────
-- _apply_course_topics is the one place the replace rule lives: every code
-- exists and is active, the course's links to ACTIVE topics become exactly the
-- given set, links to retired topics are untouched, duplicates are ignored.
-- service_role only (the importer, AUTH-028). set_course_topics is the Studio
-- entry: can_edit_course AND _studio_can_write, then the same function.
--
-- Not destructive: two new tables, a new column with a default, new
-- functions. The one DROP is author_seats_list, created again with the same
-- grants in the same transaction. No existing row is updated or deleted.
--
-- Safe to re-apply: IF NOT EXISTS, ON CONFLICT DO NOTHING, DROP ... IF EXISTS
-- then CREATE, CREATE OR REPLACE.
-- ============================================================

BEGIN;

-- ── 1. topics ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS topics (
  code        TEXT PRIMARY KEY
              CHECK (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(code) BETWEEN 2 AND 40),
  label_en    TEXT NOT NULL
              CHECK (label_en = btrim(label_en) AND char_length(label_en) BETWEEN 1 AND 40),
  label_ru    TEXT NOT NULL
              CHECK (label_ru = btrim(label_ru) AND char_length(label_ru) BETWEEN 1 AND 40),
  position    INTEGER NOT NULL,
  archived_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── 2. course_topics ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS course_topics (
  course_id  UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  topic_code TEXT NOT NULL REFERENCES topics(code) ON UPDATE RESTRICT ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (course_id, topic_code)
);

CREATE INDEX IF NOT EXISTS course_topics_topic_code_idx ON course_topics (topic_code);

-- The seed: the owner's list (0271), in this order.
INSERT INTO topics (code, label_en, label_ru, position) VALUES
  ('travel',         'Travel',                 'Путешествия',             1),
  ('movies',         'Movies and TV series',   'Фильмы и сериалы',        2),
  ('songs',          'Songs',                  'Песни',                   3),
  ('grammar',        'Grammar',                'Грамматика',              4),
  ('conversational', 'Conversational English', 'Разговорный английский',  5),
  ('relationships',  'Relationships',          'Отношения',               6),
  ('idioms',         'Idioms',                 'Идиомы',                  7),
  ('phrasal-verbs',  'Phrasal verbs',          'Фразовые глаголы',        8)
ON CONFLICT DO NOTHING;

-- ── 3. Reads ────────────────────────────────────────────────────────────
ALTER TABLE topics        ENABLE ROW LEVEL SECURITY;
ALTER TABLE course_topics ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE topics, course_topics FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE topics, course_topics TO anon, authenticated;

DROP POLICY IF EXISTS "topics: public read" ON topics;
CREATE POLICY "topics: public read"
  ON topics FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "course_topics: read with the course" ON course_topics;
CREATE POLICY "course_topics: read with the course"
  ON course_topics FOR SELECT
  USING (EXISTS (SELECT 1 FROM courses c WHERE c.id = course_topics.course_id));


-- ── 4. The grant ────────────────────────────────────────────────────────
ALTER TABLE author_seats ADD COLUMN IF NOT EXISTS can_manage_topics BOOLEAN NOT NULL DEFAULT FALSE;

CREATE OR REPLACE FUNCTION _can_manage_topics(p_user UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_user IS NOT NULL AND (
    is_admin(p_user)
    OR (
      _author_seat_active(p_user)
      AND EXISTS (SELECT 1 FROM author_seats s WHERE s.user_id = p_user AND s.can_manage_topics)
    )
  );
$$;

REVOKE ALL ON FUNCTION _can_manage_topics(UUID) FROM PUBLIC, anon, authenticated;


CREATE OR REPLACE FUNCTION can_manage_topics()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT _can_manage_topics((SELECT auth.uid()));
$$;

REVOKE ALL ON FUNCTION can_manage_topics() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION can_manage_topics() TO authenticated;


CREATE OR REPLACE FUNCTION set_author_seat_topics(p_user UUID, p_on BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me UUID := auth.uid();
BEGIN
  IF v_me IS NULL OR NOT is_admin(v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF p_on IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_value');
  END IF;

  UPDATE author_seats SET can_manage_topics = p_on, updated_at = now() WHERE user_id = p_user;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'seat_not_found');
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION set_author_seat_topics(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_author_seat_topics(UUID, BOOLEAN) TO authenticated;


-- author_seats_list, with can_manage_topics (re-emitted from 102). A new output
-- column changes the row type, which CREATE OR REPLACE cannot do.
DROP FUNCTION IF EXISTS author_seats_list();

CREATE FUNCTION author_seats_list()
RETURNS TABLE (
  user_id           UUID,
  contact           TEXT,
  kind              TEXT,
  public_name       TEXT,
  notes             TEXT,
  expires_at        TIMESTAMPTZ,
  created_at        TIMESTAMPTZ,
  is_active         BOOLEAN,
  days_left         INTEGER,
  courses           INTEGER,
  linked_students   INTEGER,
  can_import        BOOLEAN,
  can_manage_topics BOOLEAN
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
BEGIN
  IF auth.uid() IS NULL OR NOT is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT
    s.user_id,
    learner_contact_label(s.user_id),
    s.kind,
    s.public_name,
    s.notes,
    s.expires_at,
    s.created_at,
    (s.expires_at IS NULL OR s.expires_at > now()),
    CASE WHEN s.expires_at IS NULL THEN NULL
         ELSE ceil(extract(epoch FROM (s.expires_at - now())) / 86400.0)::INTEGER END,
    (SELECT count(*)::INTEGER FROM (
       SELECT ce.course_id FROM course_editors ce WHERE ce.user_id = s.user_id
       UNION
       SELECT c.id FROM courses c WHERE c.author_id = s.user_id
     ) edited),
    (SELECT count(*)::INTEGER FROM teacher_student_links l
      WHERE l.teacher_id = s.user_id AND l.ended_at IS NULL),
    s.can_import,
    s.can_manage_topics
  FROM author_seats s
  ORDER BY (s.kind = 'house') DESC, lower(s.public_name), s.user_id;
END;
$$;

REVOKE ALL ON FUNCTION author_seats_list() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION author_seats_list() TO authenticated;


-- ── 5. Topic RPCs ───────────────────────────────────────────────────────

-- Shared checks. Trimmed label, 1–40 characters; code in the stored shape.
CREATE OR REPLACE FUNCTION _topic_label_ok(p_label TEXT)
RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT p_label IS NOT NULL AND char_length(btrim(p_label)) BETWEEN 1 AND 40;
$$;

REVOKE ALL ON FUNCTION _topic_label_ok(TEXT) FROM PUBLIC, anon, authenticated;


CREATE OR REPLACE FUNCTION create_topic(p_code TEXT, p_label_en TEXT, p_label_ru TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (_studio_can_write(auth.uid()) AND _can_manage_topics(auth.uid())) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF p_code IS NULL OR p_code !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR char_length(p_code) NOT BETWEEN 2 AND 40 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'code_invalid');
  END IF;
  IF NOT _topic_label_ok(p_label_en) OR NOT _topic_label_ok(p_label_ru) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'label_invalid');
  END IF;

  LOCK TABLE topics IN SHARE ROW EXCLUSIVE MODE;

  IF EXISTS (SELECT 1 FROM topics WHERE code = p_code) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'code_taken');
  END IF;

  INSERT INTO topics (code, label_en, label_ru, position)
  VALUES (p_code, btrim(p_label_en), btrim(p_label_ru),
          COALESCE((SELECT max(position) FROM topics), 0) + 1);

  RETURN jsonb_build_object('ok', true, 'code', p_code);
END;
$$;

REVOKE ALL ON FUNCTION create_topic(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_topic(TEXT, TEXT, TEXT) TO authenticated;


CREATE OR REPLACE FUNCTION update_topic_labels(p_code TEXT, p_label_en TEXT, p_label_ru TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (_studio_can_write(auth.uid()) AND _can_manage_topics(auth.uid())) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF NOT _topic_label_ok(p_label_en) OR NOT _topic_label_ok(p_label_ru) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'label_invalid');
  END IF;

  UPDATE topics SET label_en = btrim(p_label_en), label_ru = btrim(p_label_ru)
   WHERE code = p_code;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'topic_not_found');
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION update_topic_labels(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION update_topic_labels(TEXT, TEXT, TEXT) TO authenticated;


-- p_codes must be exactly the set of every topic code, retired ones included,
-- each once. position becomes the 1-based array index.
CREATE OR REPLACE FUNCTION reorder_topics(p_codes TEXT[])
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (_studio_can_write(auth.uid()) AND _can_manage_topics(auth.uid())) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;

  LOCK TABLE topics IN SHARE ROW EXCLUSIVE MODE;

  IF p_codes IS NULL
     OR array_position(p_codes, NULL) IS NOT NULL
     OR cardinality(p_codes) <> (SELECT count(*) FROM topics)
     OR (SELECT count(DISTINCT c) FROM unnest(p_codes) AS c) <> cardinality(p_codes)
     OR EXISTS (SELECT 1 FROM unnest(p_codes) AS c WHERE NOT EXISTS (SELECT 1 FROM topics t WHERE t.code = c))
  THEN
    RETURN jsonb_build_object('ok', false, 'error', 'codes_mismatch');
  END IF;

  UPDATE topics t SET position = o.ord::INTEGER
    FROM unnest(p_codes) WITH ORDINALITY AS o(code, ord)
   WHERE t.code = o.code;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION reorder_topics(TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION reorder_topics(TEXT[]) TO authenticated;


CREATE OR REPLACE FUNCTION set_topic_archived(p_code TEXT, p_on BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT (_studio_can_write(auth.uid()) AND _can_manage_topics(auth.uid())) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF p_on IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_value');
  END IF;

  UPDATE topics
     SET archived_at = CASE WHEN p_on THEN COALESCE(archived_at, now()) ELSE NULL END
   WHERE code = p_code;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'topic_not_found');
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION set_topic_archived(TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_topic_archived(TEXT, BOOLEAN) TO authenticated;


-- Every topic, retired ones too, with how many courses link to it (drafts
-- included, which a caller's own RLS read could not count).
CREATE OR REPLACE FUNCTION topics_admin_list()
RETURNS TABLE (
  code         TEXT,
  label_en     TEXT,
  label_ru     TEXT,
  "position"   INTEGER,
  archived_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ,
  course_count INTEGER
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
BEGIN
  IF NOT _can_manage_topics(auth.uid()) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT t.code, t.label_en, t.label_ru, t.position, t.archived_at, t.created_at,
         (SELECT count(*)::INTEGER FROM course_topics ct WHERE ct.topic_code = t.code)
    FROM topics t
   ORDER BY t.position, t.code;
END;
$$;

REVOKE ALL ON FUNCTION topics_admin_list() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION topics_admin_list() TO authenticated;


-- ── 6. Course topics ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION _apply_course_topics(p_course_id UUID, p_codes TEXT[])
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_codes TEXT[];
  v_bad   TEXT;
BEGIN
  IF p_course_id IS NULL OR NOT EXISTS (SELECT 1 FROM courses WHERE id = p_course_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'course_not_found');
  END IF;

  SELECT COALESCE(array_agg(DISTINCT c), '{}') INTO v_codes
    FROM unnest(COALESCE(p_codes, '{}'::TEXT[])) AS c;

  SELECT c INTO v_bad FROM unnest(v_codes) AS c
   WHERE c IS NULL OR NOT EXISTS (SELECT 1 FROM topics t WHERE t.code = c)
   ORDER BY c LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unknown_topic', 'code', v_bad);
  END IF;

  SELECT c INTO v_bad FROM unnest(v_codes) AS c
   WHERE EXISTS (SELECT 1 FROM topics t WHERE t.code = c AND t.archived_at IS NOT NULL)
   ORDER BY c LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'retired_topic', 'code', v_bad);
  END IF;

  -- Links to active topics become exactly v_codes; links to retired topics stay.
  DELETE FROM course_topics ct
   USING topics t
   WHERE ct.course_id = p_course_id
     AND t.code = ct.topic_code
     AND t.archived_at IS NULL
     AND NOT (ct.topic_code = ANY (v_codes));

  INSERT INTO course_topics (course_id, topic_code)
  SELECT p_course_id, c FROM unnest(v_codes) AS c
  ON CONFLICT DO NOTHING;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION _apply_course_topics(UUID, TEXT[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION _apply_course_topics(UUID, TEXT[]) TO service_role;


CREATE OR REPLACE FUNCTION set_course_topics(p_course_id UUID, p_codes TEXT[])
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me UUID := auth.uid();
BEGIN
  IF v_me IS NULL OR NOT _studio_can_write(v_me)
     OR p_course_id IS NULL OR NOT can_edit_course(p_course_id, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  RETURN _apply_course_topics(p_course_id, p_codes);
END;
$$;

REVOKE ALL ON FUNCTION set_course_topics(UUID, TEXT[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_course_topics(UUID, TEXT[]) TO authenticated;

COMMIT;
