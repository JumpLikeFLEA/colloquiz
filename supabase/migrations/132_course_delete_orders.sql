-- ============================================================
-- 132_course_delete_orders.sql
--
-- PAY-008 (docs/decisions/0320): course_delete_blockers names payment orders.
-- 131 made payment_orders.course_id ON DELETE RESTRICT (0315 "Unchanged,
-- noted"). A course with only unpaid orders (created, pending, failed,
-- cancelled) had no entitlement, so course_delete_blockers returned no
-- blocker and delete_course failed on the foreign key (23503) instead of
-- answering not_deletable.
--
-- Print rule (scripts/board/backlog.mjs, M3 section header), at write time
-- and again before commit:
--   latest migration before this one        -> 131_lava_payments.sql
--   latest body of the account-delete RPC   -> 131_lava_payments.sql (not touched here)
-- Re-emitted bodies, each from its latest definition:
--   course_delete_blockers   109 (one added blocker, 'orders', after 'entitlements')
-- Not re-emitted: delete_course (latest 083) already returns not_deletable
-- with course_delete_blockers' list, so the new code reaches it unchanged.
-- REQUIRES 068, 083, 109, 131 (payment_orders).
--
-- 'orders' is ANY payment_orders row on the course, whatever its status: the
-- RESTRICT refuses the delete for every one of them, and an order is
-- bookkeeping that delete_my_account keeps (131 section 6). A paid order also
-- has an entitlement, so 'entitlements' comes first in the list either way.
-- ============================================================

-- ── 1. course_delete_blockers (re-emitted from 109) ─────────────────────
CREATE OR REPLACE FUNCTION course_delete_blockers(p_course_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me       UUID := (SELECT auth.uid());
  v_status   TEXT;
  v_blockers TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF NOT can_edit_course(p_course_id, v_me) THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;
  SELECT status INTO v_status FROM courses WHERE id = p_course_id;
  IF v_status IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'course_not_found');
  END IF;

  IF v_status = 'published' THEN
    v_blockers := array_append(v_blockers, 'published');
  END IF;
  IF EXISTS (SELECT 1 FROM course_entitlements WHERE course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'entitlements');
  END IF;
  IF EXISTS (SELECT 1 FROM payment_orders WHERE course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'orders');
  END IF;
  IF EXISTS (SELECT 1 FROM run_enrolments e JOIN course_runs r ON r.id = e.run_id
             WHERE r.course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'enrolments');
  END IF;
  IF EXISTS (SELECT 1 FROM run_invites i JOIN course_runs r ON r.id = i.run_id
             WHERE r.course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'invites');
  END IF;
  IF EXISTS (SELECT 1 FROM voice_submissions s
             WHERE s.course_id = p_course_id
                OR s.lesson_id IN (SELECT id FROM lessons WHERE course_id = p_course_id)
                OR s.lesson_version_id IN (SELECT v.id FROM lesson_versions v
                                           JOIN lessons l ON l.id = v.lesson_id
                                           WHERE l.course_id = p_course_id)) THEN
    v_blockers := array_append(v_blockers, 'recordings');
  END IF;
  IF EXISTS (SELECT 1 FROM writing_submissions s
             WHERE s.course_id = p_course_id
                OR s.lesson_id IN (SELECT id FROM lessons WHERE course_id = p_course_id)
                OR s.lesson_version_id IN (SELECT v.id FROM lesson_versions v
                                           JOIN lessons l ON l.id = v.lesson_id
                                           WHERE l.course_id = p_course_id)) THEN
    v_blockers := array_append(v_blockers, 'written_answers');
  END IF;
  IF EXISTS (SELECT 1 FROM run_final_comments c
             WHERE c.course_id = p_course_id
                OR c.run_id IN (SELECT id FROM course_runs WHERE course_id = p_course_id)) THEN
    v_blockers := array_append(v_blockers, 'final_comments');
  END IF;
  IF EXISTS (SELECT 1 FROM lesson_attempts a
             JOIN lesson_versions v ON v.id = a.lesson_version_id
             JOIN lessons l ON l.id = v.lesson_id
             WHERE l.course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'attempts');
  END IF;
  IF EXISTS (SELECT 1 FROM lesson_opens o JOIN lessons l ON l.id = o.lesson_id
             WHERE l.course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'opens');
  END IF;
  IF EXISTS (SELECT 1 FROM signup_acquisitions WHERE course_id = p_course_id) THEN
    v_blockers := array_append(v_blockers, 'signups');
  END IF;
  IF EXISTS (SELECT 1 FROM pending_claims pc, jsonb_array_elements(pc.payload) AS item
             WHERE pc.expires_at > now()
               AND jsonb_typeof(item) = 'object'
               AND item->>'lesson_version_id' IN (SELECT v.id::text FROM lesson_versions v
                                                  JOIN lessons l ON l.id = v.lesson_id
                                                  WHERE l.course_id = p_course_id)) THEN
    v_blockers := array_append(v_blockers, 'pending_claims');
  END IF;

  RETURN jsonb_build_object('ok', true, 'blockers', to_jsonb(v_blockers));
END;
$$;


REVOKE ALL ON FUNCTION course_delete_blockers(UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION course_delete_blockers(UUID) TO authenticated;
