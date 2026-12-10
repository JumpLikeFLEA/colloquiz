-- ============================================================
-- 125_access_passes.sql
--
-- Free-access passes (docs/decisions/0307): an admin lets a person open every
-- course in the catalogue without paying, by their account's email or by a
-- one-person link. For testing and marketing.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time
-- and again before commit:
--   latest migration before this one        -> 124_notebook_fix_explanation_backfill.sql
--   latest body of the account-delete RPC   -> 112_notebook.sql
-- Re-emitted bodies, each from its latest definition:
--   _lesson_access_at        058 (has_pass added, section 2)
--   delete_my_account        112 (one added DELETE, section 6)
-- REQUIRES 058, 059 (_run_invite_token_hash), 073 (learner_contact_label),
-- 088 (courses.listed), 112.
--
-- ── 1. access_passes ────────────────────────────────────────────────────
-- One row is one person's pass, or a link nobody has claimed yet. An email
-- grant has no token and is claimed when made. The raw token is 128 random
-- bits, returned to the admin once; only its SHA-256 digest is stored (059).
-- `note` is the admin's own label ("Tester, reel of 12 Dec"). Personal data:
-- no grants on the table, every read goes through a function below.
-- At most one pass per person that is not revoked (partial unique index).
--
-- ── 2. What a pass opens ────────────────────────────────────────────────
-- _lesson_access_at gains has_pass: the caller holds a pass that is not
-- revoked AND the course is published AND listed AND the lesson is not
-- archived. It opens a published lesson where an active grant does, so a
-- cohort course opens in full, whatever its schedule. A course added to the
-- catalogue later is covered; one taken out of it is not. Unlisted teacher
-- courses stay closed: their authors sell them.
-- has_course_entitlement is NOT changed, on purpose: it also shows
-- unpublished and archived lessons' metadata to a buyer (058), which a pass
-- does not buy. Voice uploads work through can_send_self_paced_voice (094),
-- which asks _lesson_access_at.
--
-- ── 3. Admin functions ──────────────────────────────────────────────────
-- access_passes_list, grant_access_pass, create_access_pass_link,
-- revoke_access_pass. Each checks is_admin itself. Errors: forbidden,
-- invalid_email, invalid_note, user_not_found, already_has_pass,
-- pass_not_found.
--
-- ── 4. The learner's side ───────────────────────────────────────────────
-- access_pass_preview (anyone holding the link; a state, never the note) and
-- claim_access_pass (signed in). An account that already has a pass does not
-- spend the link.
--
-- ── 5. Purge ────────────────────────────────────────────────────────────
-- A link nobody claimed is deleted 30 days after it ended (its expiry or its
-- revoke), daily by pg_cron: 059's rule for invite labels.
--
-- ── 6. Export and deletion ──────────────────────────────────────────────
-- my_access_passes_export returns the caller's own rows, note included.
-- delete_my_account deletes them: the profile row stays, so the ON DELETE
-- CASCADE would never fire.
--
-- Not destructive: one new table, new functions, two re-emitted. No DROP, no
-- TRUNCATE, no UPDATE or DELETE of an existing row at migration time.
-- Safe to re-apply: IF NOT EXISTS, CREATE OR REPLACE, cron.schedule upserts
-- by job name.
-- ============================================================

BEGIN;

-- ── 1. access_passes ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS access_passes (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID        REFERENCES profiles(id) ON DELETE CASCADE,
  token_hash      TEXT        UNIQUE CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  note            TEXT        CHECK (char_length(note) BETWEEN 1 AND 200),
  created_by      UUID        REFERENCES profiles(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  link_expires_at TIMESTAMPTZ,
  claimed_at      TIMESTAMPTZ,
  revoked_at      TIMESTAMPTZ,
  CONSTRAINT access_passes_holder_is_claimed CHECK ((user_id IS NULL) = (claimed_at IS NULL)),
  CONSTRAINT access_passes_link_or_holder    CHECK (token_hash IS NOT NULL OR user_id IS NOT NULL),
  CONSTRAINT access_passes_link_expires      CHECK ((token_hash IS NULL) = (link_expires_at IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS access_passes_one_active_per_user
  ON access_passes (user_id) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS access_passes_unclaimed_idx
  ON access_passes (link_expires_at) WHERE user_id IS NULL;

ALTER TABLE access_passes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE access_passes FROM PUBLIC, anon, authenticated;
-- No GRANT and no policy: only the SECURITY DEFINER functions below read or
-- write it.


-- ── 2. _lesson_access_at (re-emitted from 058, has_pass added) ──────────
CREATE OR REPLACE FUNCTION _lesson_access_at(p_lesson_id UUID, p_user_id UUID, p_now TIMESTAMPTZ)
RETURNS TABLE (state TEXT, opens_at TIMESTAMPTZ)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH k AS (
    SELECT
      l.access_level,
      l.published_version_id IS NOT NULL AS published,
      can_edit_course(l.course_id, p_user_id) AS is_editor,
      (
        c.status = 'published'
        AND l.published_version_id IS NOT NULL
        AND l.archived_at IS NULL
        AND (
          l.access_level = 'anyone'
          OR (l.access_level = 'signed_in' AND p_user_id IS NOT NULL)
        )
      ) AS level_open,
      EXISTS (
        SELECT 1 FROM course_entitlements ce
        WHERE ce.user_id = p_user_id
          AND ce.course_id = l.course_id
          AND ce.revoked_at IS NULL
      ) AS has_grant,
      -- 125 (0307): a free-access pass opens the catalogue, and only it.
      (
        c.status = 'published'
        AND c.listed
        AND l.archived_at IS NULL
        AND EXISTS (
          SELECT 1 FROM access_passes ap
          WHERE ap.user_id = p_user_id
            AND ap.revoked_at IS NULL
        )
      ) AS has_pass,
      (
        SELECT MIN(
          CASE
            WHEN l.access_level <> 'entitled' THEN '-infinity'::TIMESTAMPTZ
            WHEN l.week IS NULL THEN r.ends_at
            ELSE LEAST(r.starts_at + make_interval(days => 7 * (l.week - 1)), r.ends_at)
          END
        )
        FROM run_enrolments e
        JOIN course_runs r ON r.id = e.run_id
        WHERE e.user_id = p_user_id
          AND e.revoked_at IS NULL
          AND r.course_id = l.course_id
      ) AS unlock_at
    FROM lessons l
    JOIN courses c ON c.id = l.course_id
    WHERE l.id = p_lesson_id
  )
  SELECT
    CASE
      WHEN is_editor OR level_open                THEN 'open'
      WHEN published AND (has_grant OR has_pass)  THEN 'open'
      WHEN published AND unlock_at <= p_now       THEN 'open'
      WHEN published AND unlock_at IS NOT NULL    THEN 'scheduled'
      WHEN access_level = 'signed_in' AND p_user_id IS NULL THEN 'needs_sign_in'
      ELSE 'needs_entitlement'
    END,
    CASE
      WHEN NOT (is_editor OR level_open OR (published AND (has_grant OR has_pass)))
           AND published AND unlock_at > p_now
      THEN unlock_at
    END
  FROM k;
$$;

REVOKE ALL ON FUNCTION _lesson_access_at(UUID, UUID, TIMESTAMPTZ) FROM public, anon, authenticated;


-- ── 3. Admin functions ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION _access_pass_state(
  p_claimed_at TIMESTAMPTZ, p_revoked_at TIMESTAMPTZ, p_link_expires_at TIMESTAMPTZ, p_now TIMESTAMPTZ
)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN p_revoked_at IS NOT NULL   THEN 'revoked'
    WHEN p_claimed_at IS NOT NULL   THEN 'active'
    WHEN p_now >= p_link_expires_at THEN 'expired'
    ELSE 'pending'
  END
$$;

REVOKE ALL ON FUNCTION _access_pass_state(TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ, TIMESTAMPTZ) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION access_passes_list()
RETURNS TABLE (
  pass_id         UUID,
  contact         TEXT,
  note            TEXT,
  via             TEXT,
  state           TEXT,
  created_at      TIMESTAMPTZ,
  link_expires_at TIMESTAMPTZ,
  claimed_at      TIMESTAMPTZ,
  revoked_at      TIMESTAMPTZ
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
  SELECT ap.id,
         CASE WHEN ap.user_id IS NOT NULL THEN learner_contact_label(ap.user_id) END,
         ap.note,
         CASE WHEN ap.token_hash IS NULL THEN 'email' ELSE 'link' END,
         _access_pass_state(ap.claimed_at, ap.revoked_at, ap.link_expires_at, now()),
         ap.created_at, ap.link_expires_at, ap.claimed_at, ap.revoked_at
  FROM access_passes ap
  ORDER BY (ap.revoked_at IS NOT NULL), ap.created_at DESC, ap.id;
END;
$$;

REVOKE ALL ON FUNCTION access_passes_list() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION access_passes_list() TO authenticated;


-- By email: an existing account only, 082's lookup. Access is on at once.
CREATE OR REPLACE FUNCTION grant_access_pass(p_email TEXT, p_note TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me   UUID := auth.uid();
  v_user UUID;
  v_id   UUID;
  v_note TEXT := NULLIF(btrim(COALESCE(p_note, '')), '');
BEGIN
  IF v_me IS NULL OR NOT is_admin(v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF p_email IS NULL OR btrim(p_email) = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_email');
  END IF;
  IF char_length(v_note) > 200 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_note');
  END IF;

  SELECT u.id INTO v_user
  FROM auth.users u
  JOIN profiles p ON p.id = u.id AND p.deleted_at IS NULL
  WHERE lower(u.email) = lower(btrim(p_email))
  LIMIT 1;
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'user_not_found');
  END IF;

  BEGIN
    INSERT INTO access_passes (user_id, note, created_by, claimed_at)
    VALUES (v_user, v_note, v_me, now())
    RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'error', 'already_has_pass');
  END;
  RETURN jsonb_build_object('ok', true, 'pass_id', v_id);
END;
$$;

REVOKE ALL ON FUNCTION grant_access_pass(TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION grant_access_pass(TEXT, TEXT) TO authenticated;


CREATE OR REPLACE FUNCTION create_access_pass_link(p_note TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me      UUID := auth.uid();
  v_id      UUID;
  v_token   TEXT;
  v_expires TIMESTAMPTZ := now() + INTERVAL '30 days';
  v_note    TEXT := NULLIF(btrim(COALESCE(p_note, '')), '');
BEGIN
  IF v_me IS NULL OR NOT is_admin(v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  IF char_length(v_note) > 200 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_note');
  END IF;

  v_token := encode(extensions.gen_random_bytes(16), 'hex');
  INSERT INTO access_passes (token_hash, note, created_by, link_expires_at)
  VALUES (_run_invite_token_hash(v_token), v_note, v_me, v_expires)
  RETURNING id INTO v_id;

  -- The raw token leaves the database here and nowhere else.
  RETURN jsonb_build_object('ok', true, 'pass_id', v_id, 'token', v_token, 'expires_at', v_expires);
END;
$$;

REVOKE ALL ON FUNCTION create_access_pass_link(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_access_pass_link(TEXT) TO authenticated;


-- Ends a person's access, or cancels a link nobody claimed. Their progress
-- and anything they bought stay.
CREATE OR REPLACE FUNCTION revoke_access_pass(p_id UUID)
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
  UPDATE access_passes SET revoked_at = COALESCE(revoked_at, now()) WHERE id = p_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'pass_not_found');
  END IF;
  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION revoke_access_pass(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION revoke_access_pass(UUID) TO authenticated;


-- ── 4. The learner's side ───────────────────────────────────────────────
CREATE OR REPLACE FUNCTION access_pass_preview(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me    UUID := auth.uid();
  v_row   access_passes%ROWTYPE;
  v_state TEXT;
BEGIN
  SELECT * INTO v_row FROM access_passes WHERE token_hash = _run_invite_token_hash(p_token);
  IF NOT FOUND THEN
    RETURN jsonb_build_object('state', 'not_found');
  END IF;

  v_state := _access_pass_state(v_row.claimed_at, v_row.revoked_at, v_row.link_expires_at, now());
  IF v_state = 'active' THEN
    v_state := CASE WHEN v_row.user_id = v_me THEN 'claimed_by_you' ELSE 'used' END;
  END IF;
  RETURN jsonb_build_object(
    'state', v_state,
    'already_has_pass', v_me IS NOT NULL AND EXISTS (
      SELECT 1 FROM access_passes WHERE user_id = v_me AND revoked_at IS NULL
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION access_pass_preview(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION access_pass_preview(TEXT) TO anon, authenticated;


CREATE OR REPLACE FUNCTION claim_access_pass(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me  UUID := auth.uid();
  v_row access_passes%ROWTYPE;
BEGIN
  IF v_me IS NULL OR NOT EXISTS (SELECT 1 FROM profiles WHERE id = v_me AND deleted_at IS NULL) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unauthenticated');
  END IF;

  -- Locks the link: a second account claiming it waits here, then reads the
  -- claim and gets `used`.
  SELECT * INTO v_row FROM access_passes
  WHERE token_hash = _run_invite_token_hash(p_token)
  FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;
  IF v_row.revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'revoked');
  END IF;
  IF v_row.user_id IS NOT NULL THEN
    IF v_row.user_id = v_me THEN
      RETURN jsonb_build_object('ok', true, 'already', true);
    END IF;
    RETURN jsonb_build_object('ok', false, 'error', 'used');
  END IF;
  IF now() >= v_row.link_expires_at THEN
    RETURN jsonb_build_object('ok', false, 'error', 'expired');
  END IF;

  BEGIN
    UPDATE access_passes SET user_id = v_me, claimed_at = now() WHERE id = v_row.id;
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'error', 'already_has_pass');
  END;
  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION claim_access_pass(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION claim_access_pass(TEXT) TO authenticated;


CREATE OR REPLACE FUNCTION my_access_passes_export()
RETURNS TABLE (
  pass_id    UUID,
  via        TEXT,
  note       TEXT,
  claimed_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ap.id, CASE WHEN ap.token_hash IS NULL THEN 'email' ELSE 'link' END,
         ap.note, ap.claimed_at, ap.revoked_at
  FROM access_passes ap
  WHERE ap.user_id = (SELECT auth.uid())
  ORDER BY ap.claimed_at DESC, ap.id;
$$;

REVOKE ALL ON FUNCTION my_access_passes_export() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION my_access_passes_export() TO authenticated;


-- ── 5. Purge of unclaimed links ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION purge_unclaimed_access_passes()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted INTEGER;
BEGIN
  DELETE FROM access_passes
  WHERE user_id IS NULL
    AND LEAST(COALESCE(revoked_at, 'infinity'::timestamptz), link_expires_at) <= now() - INTERVAL '30 days';
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION purge_unclaimed_access_passes() FROM PUBLIC, anon, authenticated;

SELECT cron.schedule(
  'purge-unclaimed-access-passes',
  '29 3 * * *',
  $$ select public.purge_unclaimed_access_passes(); $$
);


-- ── 6. delete_my_account (re-emitted from 112) ──────────────────────────
CREATE OR REPLACE FUNCTION delete_my_account()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me       UUID := auth.uid();
  v_blocking JSONB;
  v_voice    TEXT[];
  v_imp_objs TEXT[];
  v_imp_files TEXT[];
BEGIN
  IF v_me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated');
  END IF;

  SELECT jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name))
    INTO v_blocking
  FROM groups g
  WHERE g.owner_id = v_me
    AND EXISTS (
      SELECT 1 FROM group_members m
      WHERE m.group_id = g.id AND m.user_id <> v_me
    );

  IF v_blocking IS NOT NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'owns_groups', 'groups', v_blocking);
  END IF;

  DELETE FROM groups g
  WHERE g.owner_id = v_me
    AND NOT EXISTS (
      SELECT 1 FROM group_members m
      WHERE m.group_id = g.id AND m.user_id <> v_me
    );

  DELETE FROM group_members WHERE user_id = v_me;

  -- Every object under the caller's segment, sent or not.
  SELECT COALESCE(array_agg(o.name ORDER BY o.name), ARRAY[]::TEXT[])
    INTO v_voice
  FROM storage.objects o
  WHERE o.bucket_id = 'voice-recordings'
    AND (storage.foldername(o.name))[2] = v_me::text;
  INSERT INTO voice_object_deletions (object_name, reason)
  SELECT unnest(v_voice), 'account_deleted'
  ON CONFLICT (object_name) DO NOTHING;

  DELETE FROM voice_feedback f
  USING voice_submissions s
  WHERE s.id = f.submission_id AND s.user_id = v_me;
  -- PROG-012 (0235): the notebook, own notes and summaries included. The profile row stays, so
  -- the ON DELETE CASCADE from profiles would never fire.
  DELETE FROM notebook_entries         WHERE user_id = v_me;
  DELETE FROM notebook_summaries       WHERE user_id = v_me;
  DELETE FROM voice_submissions        WHERE user_id = v_me;
  -- WRITE-002 (0225 Decision 10): written answers and the feedback on them.
  DELETE FROM writing_feedback f
  USING writing_submissions s
  WHERE s.id = f.submission_id AND s.user_id = v_me;
  DELETE FROM writing_submissions      WHERE user_id = v_me;
  -- VOICE-011: the send ledger. The profile row stays, so its ON DELETE CASCADE never fires;
  -- analyses went with the takes above.
  DELETE FROM voice_analysis_sends     WHERE user_id = v_me;
  DELETE FROM run_final_comments       WHERE user_id = v_me;
  -- CNT-018 (docs/decisions/0203): the caller's course imports. The profile row stays, so the
  -- ON DELETE CASCADE would never fire. What the rows and the bucket still hold is returned
  -- for the route to remove (the voice_objects pattern); the daily sweep catches what fails.
  SELECT COALESCE(array_agg(o.name ORDER BY o.name), ARRAY[]::TEXT[])
    INTO v_imp_objs
  FROM storage.objects o
  WHERE o.bucket_id = 'course-imports'
    AND (storage.foldername(o.name))[1] = v_me::text;
  SELECT COALESCE(array_agg(c.anthropic_file_id), ARRAY[]::TEXT[])
    INTO v_imp_files
  FROM course_imports c
  WHERE c.user_id = v_me AND c.anthropic_file_id IS NOT NULL;
  DELETE FROM course_imports           WHERE user_id = v_me;

  DELETE FROM notifications            WHERE user_id = v_me;
  DELETE FROM notification_preferences WHERE user_id = v_me;
  DELETE FROM quiz_sessions            WHERE user_id = v_me;
  DELETE FROM lesson_attempts          WHERE user_id = v_me;
  DELETE FROM signup_acquisitions      WHERE user_id = v_me;
  DELETE FROM lesson_opens             WHERE user_id = v_me;
  DELETE FROM run_invites              WHERE claimed_by = v_me;
  DELETE FROM run_enrolments           WHERE user_id = v_me;
  DELETE FROM course_entitlements      WHERE user_id = v_me;
  -- 125 (0307): the caller's free-access passes, with the admin's note on them.
  DELETE FROM access_passes            WHERE user_id = v_me;
  -- TCH-001 (privacy-policy.md §9: "then deleted outright").
  DELETE FROM teacher_student_links    WHERE student_id = v_me OR teacher_id = v_me;
  DELETE FROM teacher_join_tokens      WHERE teacher_id = v_me;
  -- TCH-002: the caller's own groups (memberships cascade). Memberships of the
  -- caller as a student go with the link deletes above (trigger, section 3).
  DELETE FROM teacher_groups           WHERE teacher_id = v_me;
  -- TCH-004 (0144 Q4; privacy-policy.md §9): every conversation the caller is a
  -- party to, both sides. Messages (and anything a later card hangs off them)
  -- go with the conversation by ON DELETE CASCADE.
  DELETE FROM teacher_conversations    WHERE student_id = v_me OR teacher_id = v_me;
  -- TCH-005 (privacy-policy.md §9: "removed from the teacher's groups and homework"):
  -- the caller's own assignments (targets cascade) and, as a student, their direct
  -- targets. Group-derived homework ended with the 077 membership trigger.
  DELETE FROM homework_assignments     WHERE teacher_id = v_me;
  DELETE FROM homework_targets         WHERE student_id = v_me;
  -- TCH-007 (0154 Decision 8): the caller's seat, with its public name and the
  -- admin's notes. The profile row stays, so the cascade would not remove it.
  DELETE FROM author_seats             WHERE user_id = v_me;
  -- COH-016 (privacy-policy.md section 9: "delete your calendar feed token"). The profile
  -- row stays, so the ON DELETE CASCADE on the token table would never fire.
  DELETE FROM calendar_feed_tokens     WHERE user_id = v_me;
  -- COH-010 (privacy-policy.md section 9: "your Telegram chat id"). The profile row
  -- stays, so the ON DELETE CASCADE on these tables would never fire.
  DELETE FROM telegram_link_tokens     WHERE user_id = v_me;
  DELETE FROM telegram_links           WHERE user_id = v_me;

  UPDATE profiles
     SET full_name           = NULL,
         city                = NULL,
         display_name        = 'Deleted user',
         avatar_url          = NULL,
         leaderboard_opt_out = TRUE,
         deleted_at          = now()
   WHERE id = v_me;

  RETURN jsonb_build_object('ok', true, 'voice_objects', to_jsonb(v_voice),
                            'import_objects', to_jsonb(v_imp_objs), 'import_files', to_jsonb(v_imp_files));
END;
$$;

REVOKE ALL ON FUNCTION delete_my_account() FROM public, anon;
GRANT EXECUTE ON FUNCTION delete_my_account() TO authenticated;

COMMIT;
