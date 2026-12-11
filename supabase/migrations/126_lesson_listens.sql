-- ============================================================
-- 126_lesson_listens.sql
--
-- PROG-026 (#387), docs/decisions/0310: which audio clips a signed-in
-- learner has listened to. This file stores listens; it does NOT change the
-- completion rule. 127 backfills listens for learners complete today (applied
-- only on the owner's word), then 128 re-emits lesson_completion() with clips
-- as required blocks. The order is the point: 127 reads the CURRENT
-- lesson_completion(), so it needs no copy of the old rule, and no learner is
-- ever counted incomplete between the two.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time
-- and again before commit:
--   latest migration before this one        -> 125_access_passes.sql
--   latest body of the account-delete RPC   -> 125_access_passes.sql
-- Re-emitted bodies, each from its latest definition:
--   publish_lesson        083 (one added SET line, section 4)
--   claim_pending_claim   049 (listen elements recorded, section 5)
--   delete_my_account     125 (one added DELETE, section 6)
-- REQUIRES 041 (lessons, lesson_versions), 049, 083, 125, can_read_lesson.
--
-- ── 1. What a clip is ───────────────────────────────────────────────────
-- An audio clip is a top-level block of a version's document with
-- kind = 'theory' AND type = 'audio' (lib/lessons/theoryBlocks.ts,
-- AudioBlockSchema). _audio_block_ids(document) is the one SQL reading of
-- that; publish, record_lesson_listen, the claim path and 128 all use it.
--
-- ── 2. lesson_listens ──────────────────────────────────────────────────
-- One row per (user, version, block), the first listen only. `source` says
-- whether the listen was measured by the player ('played') or written by the
-- 127 backfill ('backfill'), so a backfilled row never claims a listen that
-- was not measured; the export carries it. Owner-read RLS + SELECT to
-- authenticated (the lesson_opens precedent, 056); no write grant to anyone.
--
-- ── 3. record_lesson_listen: the only writer for a session ─────────────
-- SECURITY DEFINER, auth.uid(): anon records nothing. Refuses a version the
-- caller cannot read, and a block that is not an audio clip of that
-- version's own document. Idempotent: a second call changes nothing, so it
-- never upgrades or downgrades `source`; it always writes 'played'.
--
-- ── 4. lessons.published_audio_count ───────────────────────────────────
-- Set by publish_lesson from the published document, in SQL (owner,
-- 2026-12-11: the signature and the publish route are unchanged), beside
-- published_item_count, so the anonymous course page can apply 0310's rule
-- without the document. Filled here for lessons already published: an UPDATE
-- of existing rows, a derived column only (no row becomes invalid) — the
-- gate's item 4 still asks for the owner's word on this file.
--
-- ── 5. The claim path (0048, 049) ───────────────────────────────────────
-- The cross-browser pending_claims payload stays one JSON array. A listen
-- travels as an element {"kind":"listen","lesson_version_id","block_id"};
-- record_lesson_attempts (048) already skips any element without an
-- attempt_id, so it is not re-emitted. claim_pending_claim then records each
-- listen element through record_lesson_listen itself, so a forged payload
-- meets the same read and audio-block checks as a direct call.
--
-- ── 6. delete_my_account ───────────────────────────────────────────────
-- The profile row stays (docs/adr/0002), so the FK cascade never fires: an
-- explicit DELETE, as for lesson_opens.
--
-- Safe to re-apply.
-- ============================================================

BEGIN;

-- == 1. _audio_block_ids ==================================================
CREATE OR REPLACE FUNCTION _audio_block_ids(p_document JSONB)
RETURNS SETOF TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT DISTINCT b->>'id'
  FROM jsonb_array_elements(
    CASE WHEN jsonb_typeof(p_document) = 'array' THEN p_document ELSE '[]'::jsonb END
  ) b
  WHERE b->>'kind' = 'theory' AND b->>'type' = 'audio' AND COALESCE(b->>'id', '') <> '';
$$;

REVOKE ALL ON FUNCTION _audio_block_ids(JSONB) FROM public, anon, authenticated;


-- == 2. lesson_listens ====================================================
CREATE TABLE IF NOT EXISTS lesson_listens (
  user_id           UUID        NOT NULL REFERENCES profiles(id)        ON DELETE CASCADE,
  lesson_version_id UUID        NOT NULL REFERENCES lesson_versions(id) ON DELETE CASCADE,
  block_id          TEXT        NOT NULL CHECK (block_id <> ''),
  first_listened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source            TEXT        NOT NULL DEFAULT 'played' CHECK (source IN ('played', 'backfill')),
  PRIMARY KEY (user_id, lesson_version_id, block_id)
);

-- The PK leads with user_id (the owner read, the export, one learner's
-- completion); this one serves completion across learners (Studio stats).
CREATE INDEX IF NOT EXISTS lesson_listens_version_idx
  ON lesson_listens (lesson_version_id);

ALTER TABLE lesson_listens ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE lesson_listens FROM anon, authenticated;
GRANT SELECT ON TABLE lesson_listens TO authenticated;

DROP POLICY IF EXISTS "lesson_listens: owner read" ON lesson_listens;
CREATE POLICY "lesson_listens: owner read"
  ON lesson_listens FOR SELECT
  USING (user_id = (SELECT auth.uid()));


-- == 3. record_lesson_listen ==============================================
-- Returns { ok, ... } rather than raising, as record_lesson_open does: the
-- player fires it and forgets it.
CREATE OR REPLACE FUNCTION record_lesson_listen(p_lesson_version_id UUID, p_block_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me        UUID := auth.uid();
  v_lesson_id UUID;
  v_document  JSONB;
BEGIN
  IF v_me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unauthenticated');
  END IF;

  SELECT lesson_id, document INTO v_lesson_id, v_document
  FROM lesson_versions WHERE id = p_lesson_version_id;

  IF v_lesson_id IS NULL OR NOT can_read_lesson(v_lesson_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_readable');
  END IF;

  IF p_block_id IS NULL
     OR NOT EXISTS (SELECT 1 FROM _audio_block_ids(v_document) a WHERE a = p_block_id) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_audio');
  END IF;

  INSERT INTO lesson_listens (user_id, lesson_version_id, block_id, source)
  VALUES (v_me, p_lesson_version_id, p_block_id, 'played')
  ON CONFLICT (user_id, lesson_version_id, block_id) DO NOTHING;

  IF FOUND THEN
    RETURN jsonb_build_object('ok', true);
  END IF;
  RETURN jsonb_build_object('ok', true, 'already', true);
END;
$$;

REVOKE ALL ON FUNCTION record_lesson_listen(UUID, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION record_lesson_listen(UUID, TEXT) TO authenticated;


-- == 4. lessons.published_audio_count =====================================
ALTER TABLE lessons
  ADD COLUMN IF NOT EXISTS published_audio_count INT NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lessons_published_audio_count_nonneg') THEN
    ALTER TABLE lessons ADD CONSTRAINT lessons_published_audio_count_nonneg
      CHECK (published_audio_count >= 0);
  END IF;
END;
$$;

-- Lessons already published: from their published document. IS DISTINCT
-- FROM so a re-apply touches no row.
UPDATE lessons l
SET published_audio_count = c.n
FROM (
  SELECT l2.id, (SELECT count(*)::INT FROM _audio_block_ids(v.document)) AS n
  FROM lessons l2
  JOIN lesson_versions v ON v.id = l2.published_version_id
) c
WHERE c.id = l.id AND l.published_audio_count IS DISTINCT FROM c.n;

-- publish_lesson: from 083_seat_freeze.sql, one added SET line and one added
-- key in the success result.
CREATE OR REPLACE FUNCTION publish_lesson(
  p_lesson_id            UUID,
  p_expected_version_id  UUID,
  p_item_count           INT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me          UUID := (SELECT auth.uid());
  v_course      UUID;
  v_level       TEXT;
  v_week        SMALLINT;
  v_latest_id   UUID;
  v_audio_count INT;
BEGIN
  SELECT course_id, access_level, week INTO v_course, v_level, v_week
  FROM lessons WHERE id = p_lesson_id FOR UPDATE;
  IF v_course IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'lesson_not_found');
  END IF;
  IF NOT can_edit_course(v_course, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  -- TCH-008: a lapsed (or absent) seat reads but does not write.
  IF NOT _studio_can_write(v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'seat_lapsed');
  END IF;
  IF p_item_count IS NULL OR p_item_count < 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_item_count');
  END IF;
  IF v_level = 'entitled' AND v_week IS NULL
     AND EXISTS (SELECT 1 FROM courses WHERE id = v_course AND format = 'cohort') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'week_required');
  END IF;

  SELECT id INTO v_latest_id FROM lesson_versions
  WHERE lesson_id = p_lesson_id
  ORDER BY created_at DESC LIMIT 1;
  IF v_latest_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'no_draft');
  END IF;

  IF p_expected_version_id IS DISTINCT FROM v_latest_id THEN
    RETURN jsonb_build_object('ok', false, 'error', 'stale');
  END IF;

  -- 126 (0310): the clips of the version being published, from its own document.
  SELECT count(*)::INT INTO v_audio_count
  FROM lesson_versions v, _audio_block_ids(v.document)
  WHERE v.id = p_expected_version_id;

  UPDATE lessons
  SET published_version_id = p_expected_version_id,
      published_item_count = p_item_count,
      published_audio_count = v_audio_count,
      slug_frozen_at = COALESCE(slug_frozen_at, now())
  WHERE id = p_lesson_id;

  RETURN jsonb_build_object('ok', true, 'version_id', p_expected_version_id, 'item_count', p_item_count,
                            'audio_count', v_audio_count);
END;
$$;

REVOKE ALL ON FUNCTION publish_lesson(UUID, UUID, INT) FROM public, anon;
GRANT EXECUTE ON FUNCTION publish_lesson(UUID, UUID, INT) TO authenticated;


-- == 5. claim_pending_claim: from 049, listens recorded too ===============
CREATE OR REPLACE FUNCTION claim_pending_claim(p_token_hash TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me         UUID := auth.uid();
  v_payload    JSONB;
  v_expires_at TIMESTAMPTZ;
  v_result     JSONB;
  v_item       JSONB;
  v_version    UUID;
  v_listen     JSONB;
  v_listened   INT := 0;
BEGIN
  IF v_me IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'unauthenticated');
  END IF;

  -- Delete on lookup: a second claim of the same token finds no row and
  -- reports not_found, which is what makes a replay a no-op rather than a
  -- separate check-then-mark-claimed step that could race.
  DELETE FROM pending_claims
  WHERE token_hash = p_token_hash
  RETURNING payload, expires_at INTO v_payload, v_expires_at;

  IF v_payload IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_found');
  END IF;

  IF v_expires_at < NOW() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'expired');
  END IF;

  -- Attempts: listen elements carry no attempt_id, so this skips them (048).
  v_result := record_lesson_attempts(v_payload);

  -- 126 (0310): listen elements, each through record_lesson_listen, so the
  -- read and audio-block checks are the same as a direct call's. A malformed
  -- element is skipped, as record_lesson_attempts skips one.
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_payload)
  LOOP
    CONTINUE WHEN jsonb_typeof(v_item) <> 'object' OR v_item->>'kind' IS DISTINCT FROM 'listen';
    BEGIN
      v_version := NULLIF(v_item->>'lesson_version_id', '')::UUID;
    EXCEPTION WHEN OTHERS THEN
      CONTINUE;
    END;
    CONTINUE WHEN v_version IS NULL;
    v_listen := record_lesson_listen(v_version, v_item->>'block_id');
    IF v_listen->>'ok' = 'true' AND v_listen->>'already' IS NULL THEN
      v_listened := v_listened + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'result', v_result, 'listens', v_listened);
END;
$$;

REVOKE ALL ON FUNCTION claim_pending_claim(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION claim_pending_claim(TEXT) TO authenticated;


-- == 6. delete_my_account: from 125, one added DELETE =====================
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
  -- 126 (0310): the clips the caller listened to.
  DELETE FROM lesson_listens           WHERE user_id = v_me;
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
