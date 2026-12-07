-- ============================================================
-- 122_level_b1_plus.sql
--
-- A course may declare level B1+, between B1 and B2 (owner, 2026-12-07,
-- docs/decisions/0294). The partner's scripts already use it: four courses
-- imported on 2026-12-07 had to be stored as B1 because the list stopped at
-- A1..C2.
--
-- Widens the level list in the five places that hold it:
--   - courses_level_check            (042)
--   - course_imports_level_check     (103)
--   - create_course                  (latest body: 082)
--   - update_course                  (latest body: 083)
--   - course_import_create           (latest body: 103)
-- Each function body is verbatim from its latest migration except the list.
-- Widening a CHECK leaves every existing row valid. Nothing is dropped but the
-- two constraints, which are re-added at once in the same transaction.
--
-- lib/courseLevels.ts (CEFR_LEVELS) mirrors this list and moves with it.
--
-- Safe to re-apply: the constraints are dropped IF EXISTS and re-added, and
-- every function is CREATE OR REPLACE.
-- Verify: supabase/verify/122_level_b1_plus.sql.
-- ============================================================

BEGIN;

-- ── 1. The two CHECK constraints ───────────────────────────────────────
ALTER TABLE courses DROP CONSTRAINT IF EXISTS courses_level_check;
ALTER TABLE courses
  ADD CONSTRAINT courses_level_check
  CHECK (level IN ('A1', 'A2', 'B1', 'B1+', 'B2', 'C1', 'C2'));

ALTER TABLE course_imports DROP CONSTRAINT IF EXISTS course_imports_level_check;
ALTER TABLE course_imports
  ADD CONSTRAINT course_imports_level_check
  CHECK (level IN ('A1', 'A2', 'B1', 'B1+', 'B2', 'C1', 'C2'));


-- ── 2. create_course (re-emitted from 082) ─────────────────────────────
CREATE OR REPLACE FUNCTION create_course(p_slug TEXT, p_title TEXT, p_level TEXT, p_description TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me       UUID := (SELECT auth.uid());
  v_is_admin BOOLEAN;
  v_id       UUID;
BEGIN
  IF v_me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  v_is_admin := is_admin(v_me);
  IF NOT v_is_admin AND NOT _author_seat_active(v_me) THEN
    -- TCH-007: a lapsed seat is told so; no seat at all is simply forbidden.
    IF EXISTS (SELECT 1 FROM author_seats WHERE user_id = v_me) THEN
      RETURN jsonb_build_object('ok', false, 'error', 'seat_lapsed');
    END IF;
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF p_title IS NULL OR btrim(p_title) = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_title');
  END IF;
  IF p_slug IS NULL OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_slug');
  END IF;
  IF p_level IS NULL OR p_level NOT IN ('A1', 'A2', 'B1', 'B1+', 'B2', 'C1', 'C2') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_level');
  END IF;
  IF EXISTS (SELECT 1 FROM courses WHERE slug = p_slug) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'slug_taken');
  END IF;

  BEGIN
    INSERT INTO courses (slug, title, description, level, status, author_id)
    VALUES (p_slug, p_title, p_description, p_level, 'draft', v_me)
    RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'error', 'slug_taken');
  END;

  IF NOT v_is_admin THEN
    INSERT INTO course_editors (course_id, user_id, granted_by)
    VALUES (v_id, v_me, v_me);
  END IF;

  RETURN jsonb_build_object('ok', true, 'course_id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION create_course(TEXT, TEXT, TEXT, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION create_course(TEXT, TEXT, TEXT, TEXT) TO authenticated;


-- ── 3. update_course (re-emitted from 083) ─────────────────────────────
CREATE OR REPLACE FUNCTION update_course(
  p_course_id       UUID,
  p_title           TEXT,
  p_description     TEXT,
  p_level           TEXT,
  p_subtitle        TEXT,
  p_cover_image_url TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me     UUID := (SELECT auth.uid());
  v_status TEXT;
BEGIN
  IF NOT can_edit_course(p_course_id, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  -- TCH-008: a lapsed (or absent) seat reads but does not write.
  IF NOT _studio_can_write(v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'seat_lapsed');
  END IF;
  IF p_title IS NULL OR btrim(p_title) = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_title');
  END IF;
  IF p_level IS NULL OR p_level NOT IN ('A1', 'A2', 'B1', 'B1+', 'B2', 'C1', 'C2') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_level');
  END IF;
  IF p_subtitle IS NOT NULL AND char_length(p_subtitle) > 200 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'subtitle_too_long');
  END IF;

  SELECT status INTO v_status FROM courses WHERE id = p_course_id;
  IF v_status IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'course_not_found');
  END IF;
  IF v_status = 'published' AND p_cover_image_url IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'missing_cover');
  END IF;
  IF v_status = 'published' AND p_subtitle IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'missing_subtitle');
  END IF;

  UPDATE courses
  SET title = p_title,
      description = p_description,
      level = p_level,
      subtitle = p_subtitle,
      cover_image_url = p_cover_image_url
  WHERE id = p_course_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION update_course(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION update_course(UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;


-- ── 4. course_import_create (re-emitted from 103) ──────────────────────
CREATE OR REPLACE FUNCTION course_import_create(
  p_object_name TEXT,
  p_format      TEXT,
  p_title       TEXT,
  p_slug        TEXT,
  p_level       TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me UUID := (SELECT auth.uid());
  v_id UUID;
BEGIN
  IF v_me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF NOT _can_import(v_me) THEN
    -- A seat that holds the grant but has lapsed is told so; everything else is forbidden.
    IF EXISTS (SELECT 1 FROM author_seats s WHERE s.user_id = v_me AND s.can_import) THEN
      RETURN jsonb_build_object('ok', false, 'error', 'seat_lapsed');
    END IF;
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF NOT _studio_can_write(v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'seat_lapsed');
  END IF;

  IF p_title IS NULL OR btrim(p_title) = '' OR char_length(btrim(p_title)) > 200 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_title');
  END IF;
  IF p_slug IS NULL OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR char_length(p_slug) > 80 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_slug');
  END IF;
  IF p_level IS NULL OR p_level NOT IN ('A1', 'A2', 'B1', 'B1+', 'B2', 'C1', 'C2') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_level');
  END IF;
  IF p_format IS NULL OR p_format NOT IN ('pdf', 'docx', 'markdown', 'text') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_format');
  END IF;

  IF p_object_name IS NULL
     OR (storage.foldername(p_object_name))[1] IS DISTINCT FROM v_me::text
     OR NOT EXISTS (
       SELECT 1 FROM storage.objects o
       WHERE o.bucket_id = 'course-imports' AND o.name = p_object_name
     )
     OR EXISTS (SELECT 1 FROM course_imports c WHERE c.object_name = p_object_name) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'file_missing');
  END IF;

  IF EXISTS (SELECT 1 FROM courses WHERE slug = p_slug)
     OR EXISTS (
       SELECT 1 FROM course_imports c
       WHERE c.slug = p_slug AND c.status IN ('pending', 'planning', 'drafting', 'committing')
     ) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'slug_taken');
  END IF;

  BEGIN
    INSERT INTO course_imports (user_id, format, object_name, title, slug, level)
    VALUES (v_me, p_format, p_object_name, btrim(p_title), p_slug, p_level)
    RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'error', 'slug_taken');
  END;

  RETURN jsonb_build_object('ok', true, 'import_id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION course_import_create(TEXT, TEXT, TEXT, TEXT, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION course_import_create(TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;

COMMIT;
