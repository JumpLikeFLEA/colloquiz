# 0310 — Audio counts toward done

Status: decided by the owner, 2026-12-11. Cards: PROG-026 (the rule in SQL), PLAY-027 (the
player). Revises 0143 Decision 1 and 0217 Decision 5 (audio gates completion, never answering).
Extends 0297 Decision 1.

## Context

Owner's report (2026-12-11): a learner who listened to a chapter's audio sees no progress when the
chapter has no exercises. Audio is the most important part of a lesson, so a lesson is not done
without it.

What the code does today:

- `app/components/lesson-player/LessonContents.tsx` (`ChapterList`, comment at line 239): a chapter
  with no exercise is done only when the whole lesson is complete (0297 Decision 1).
- `app/components/lesson-player/LessonPlayer.tsx:524`: `complete: total > 0 && answered === total`.
  A lesson with no exercises is therefore never complete in the player, so no such chapter ever
  turns done there.
- `supabase/migrations/075_lesson_completion.sql`, `lesson_completion()`: audio plays no part. A
  lesson with exercises completes on the answers alone; one with none completes on a
  `lesson_opens` row (0143).

## References

- Open edX counts a video as complete at 95% watched (`COMPLETION_VIDEO_COMPLETE_PERCENTAGE`).
- Coursera ticks a lecture once it has played to the end.
- Stepik marks a step done once it is viewed.

## Decision

1. **A clip is listened once 80% of its length has actually been played**: the sum of the
   `audio.played` ranges, so scrubbing to the end does not count. A clip under 10 s counts on
   `ended`.
2. **Every clip in a lesson is required.**
3. **A chapter is done when its exercises are answered and its clips listened.** A chapter with
   neither keeps 0297 Decision 1.
4. **A lesson is complete when every exercise is answered and every clip listened, on any
   version.** A lesson with neither completes on open, as today. This revises 0143 Decision 1 and
   0217 Decision 5: audio gates completion, never answering.
5. **Learners complete today stay complete.** A one-off backfill of listens, applied on the owner's
   word (it is an INSERT for existing learners, outside the hosted gate's automatic scope).
6. **The strip and the sidebar counts include clips as steps.** The course page tile keeps
   counting exercises.
7. **Video stays decorative.** A later card if asked.
8. **A "Listened" line under a clip once it counts.**

## Revisit if

- Learners report a clip that will not count (slow networks, Safari's played ranges).
- The partner wants a per-clip "required" switch.
