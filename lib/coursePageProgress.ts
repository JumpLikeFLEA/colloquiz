/**
 * SHELL-008 — pure helpers for the course page, kept import-free (no
 * `@/lib/supabase/server`) so they're unit-testable under the "unit" vitest
 * project, which has no `@/` alias (vitest.config.mts, docs/decisions/0004).
 * lib/coursePage.ts (the server-bound data fetcher) imports `PublicCourseLesson`
 * from here as a type only.
 */

/** `lessons.access_level` (migration 055, docs/decisions/0094); one
 * definition, in lib/lessonAccessLevels.ts (AUTH-009). */
import type { LessonAccessLevel } from "./lessonAccessLevels";
export type { LessonAccessLevel };

/**
 * What the CALLER may do with a lesson, as `course_lesson_states` /
 * `lesson_state` (migration 055) return it. Derived in SQL from
 * `can_read_lesson`, the one entitlement function; TypeScript only reads it
 * (CNT-014, docs/decisions/0102).
 */
export type LessonState = "open" | "needs_sign_in" | "needs_entitlement" | "scheduled";

/**
 * `opens_at` is set only on a `scheduled` row (058 §3, docs/decisions/0105
 * Decision 4): the earliest unlock moment over the caller's non-revoked
 * runs. NULL on every other state.
 */
export type LessonStateRow = {
  lesson_id: string;
  access_level: LessonAccessLevel;
  state: LessonState;
  opens_at: string | null;
};

export type PublicCourseLesson = {
  slug: string;
  title: string;
  description: string | null;
  itemCount: number;
  /** `published_audio_count` (migration 126): the published version's clips,
   * each a required step (PLAY-027, docs/decisions/0310). */
  audioCount: number;
  estimatedMinutes: number | null;
  accessLevel: LessonAccessLevel;
  state: LessonState;
  /** ISO instant, set only when `state` is `scheduled` (COH-004). */
  opensAt: string | null;
  /** `lessons.week` (058); null on a self-paced course's lessons. */
  week: number | null;
  ordinal: number;
};

/**
 * Joins each lesson row to its `course_lesson_states` row by id. Every row
 * the course page lists has one: the state function's rows are "listed OR
 * readable by the caller" (055 §4), a superset of what `publishedLessonsOnly`
 * keeps. A missing row means the two disagree, which is an invariant break,
 * not a state to render — so it throws (lib/publicLesson.ts precedent)
 * rather than guessing one.
 */
export function attachLessonStates<T extends { id: string }>(
  rows: readonly T[],
  states: readonly LessonStateRow[],
): (T & { accessLevel: LessonAccessLevel; state: LessonState; opensAt: string | null })[] {
  const byId = new Map(states.map((s) => [s.lesson_id, s]));
  return rows.map((row) => {
    const s = byId.get(row.id);
    if (!s) throw new Error(`course_lesson_states returned no row for listed lesson ${row.id}`);
    return { ...row, accessLevel: s.access_level, state: s.state, opensAt: s.opens_at };
  });
}

/**
 * The course page's and the landing's one-tap CTA target (SHELL-008,
 * SHELL-010): the lowest-ordinal lesson whose SQL state for the caller is
 * `open` — for an anonymous visitor, exactly the lessons open to anyone.
 * Never re-derives "free" from position (docs/handoff.md, "Ordinal-derived
 * free samples"): ordinal only picks among lessons SQL already opened.
 * `null` when nothing is open to the caller (a cohort course a visitor
 * isn't enrolled in, from COH-002).
 */
export function firstOpenLesson(lessons: readonly PublicCourseLesson[]): PublicCourseLesson | null {
  return [...lessons].filter((l) => l.state === "open").sort((a, b) => a.ordinal - b.ordinal)[0] ?? null;
}

/**
 * ANON-011 — the sign-in screen's "start with an open lesson" link
 * (docs/decisions/0094 Decision 2, option C's residual gap). Same rule as
 * `firstOpenLesson`, over raw rows: published, not archived, state `open`
 * from `course_lesson_states`, first in the order the rows arrive (the
 * caller reads them ordinal-then-slug, the course page's order). `null` when
 * no lesson is open to the caller.
 */
export function firstOpenLessonLink<
  T extends { id: string; slug: string; title: string; published_version_id: string | null; archived_at: string | null },
>(rows: readonly T[], states: readonly LessonStateRow[]): { slug: string; title: string } | null {
  const open = attachLessonStates(publishedLessonsOnly(rows), states).find((l) => l.state === "open");
  return open ? { slug: open.slug, title: open.title } : null;
}

/**
 * What `get_course_attempt_summary` (migrations 075, 128, 135;
 * docs/decisions/0143, 0310, 0330) reports for a lesson the caller has
 * started or completed. A row exists once the lesson is complete, has an
 * exercise answered, or has a clip heard: a row that is not complete is a
 * started lesson. `complete` is decided in SQL (`lesson_completion()`);
 * nothing here recomputes it. `bestPercent` is null unless the lesson is
 * complete, so an in-progress lesson carries no score. The `exercises*`
 * fields count exercises only (0310 Decision 6).
 */
export type LessonAttemptSummary = {
  bestPercent: number | null;
  complete: boolean;
  exercisesAnswered: number;
  exercisesTotal: number;
};
export type AttemptsByLessonSlug = Readonly<Record<string, LessonAttemptSummary>>;

/** Shape of one `get_course_attempt_summary` row. */
export type AttemptSummaryRow = {
  lesson_slug: string;
  best_percent: number | null;
  complete: boolean;
  exercises_answered: number;
  exercises_total: number;
};

export function attemptsFromSummaryRows(rows: readonly AttemptSummaryRow[]): AttemptsByLessonSlug {
  const map: Record<string, LessonAttemptSummary> = {};
  for (const r of rows) {
    map[r.lesson_slug] = {
      bestPercent: r.best_percent,
      complete: r.complete,
      exercisesAnswered: r.exercises_answered,
      exercisesTotal: r.exercises_total,
    };
  }
  return map;
}

export function bestScoreForLesson(slug: string, attempts: AttemptsByLessonSlug): number | null {
  return attempts[slug]?.bestPercent ?? null;
}

/** A lesson's row state on the course page: completed (with or without a
 * score), in progress (started and not complete, no score), or neither. An
 * in-progress lesson with no exercise answered (only a clip heard, PROG-027)
 * has `answered: 0`; the row labels that "Started" rather than "0 of N". */
export type LessonRowProgress = {
  complete: boolean;
  bestPercent: number | null;
  inProgress: { answered: number; total: number } | null;
};

export function lessonRowProgress(slug: string, attempts: AttemptsByLessonSlug): LessonRowProgress {
  const a = attempts[slug];
  if (!a) return { complete: false, bestPercent: null, inProgress: null };
  if (a.complete) return { complete: true, bestPercent: a.bestPercent, inProgress: null };
  return {
    complete: false,
    bestPercent: null,
    inProgress: { answered: a.exercisesAnswered, total: a.exercisesTotal },
  };
}

/** `attempted` is the number of COMPLETED lessons (0143); the field name is
 * kept so the callers and copy keys do not churn. */
export type CourseProgress = { attempted: number; total: number; averagePercent: number | null };

export function courseProgress(
  lessons: readonly { slug: string }[],
  attempts: AttemptsByLessonSlug,
): CourseProgress {
  const total = lessons.length;
  const completed = lessons.filter((l) => attempts[l.slug]?.complete === true);
  const scores = completed
    .map((l) => attempts[l.slug].bestPercent)
    .filter((p): p is number => p !== null);
  const averagePercent = scores.length === 0 ? null : Math.round(scores.reduce((acc, p) => acc + p, 0) / scores.length);
  return { attempted: completed.length, total, averagePercent };
}

/**
 * Drops draft and archived lessons from a lessons read (docs/decisions/0079
 * D4). Same two conditions, and the same reason, as lib/catalogueSummary.ts:
 * "lessons: editor read" (migration 041) returns every lesson of a course to
 * a signed-in editor, drafts and archived ones included, so a public page
 * that leaned on RLS alone listed lessons to an editor that 404 on tap
 * (lib/publicLesson.ts serves `published_version_id IS NOT NULL` only). For
 * everyone else "lessons: published read" (041, amended by 044) has already
 * excluded these rows, so this changes nothing for them.
 */
export function publishedLessonsOnly<T extends { published_version_id: string | null; archived_at: string | null }>(
  rows: readonly T[],
): T[] {
  return rows.filter((r) => r.published_version_id !== null && r.archived_at === null);
}

export type CourseTotals = {
  lessonCount: number;
  exerciseCount: number;
  totalMinutes: number | null;
  allFree: boolean;
  allOpen: boolean;
};

/**
 * The course page hero's size line and "whole course is free" flag
 * (docs/decisions/0079 D1/D3). `exerciseCount` sums each lesson's
 * `published_item_count` (= its practice-block count). `totalMinutes` follows
 * lib/catalogueSummary.ts's rule — null rather than a partial sum when any
 * lesson has no estimate, so the hero never understates the course and
 * never disagrees with the catalogue card that led here.
 *
 * `allFree` (the "whole course free" pill) is about the course, not the
 * caller: every lesson's SQL `access_level` is `anyone`. `allOpen` is about
 * the caller: every lesson's SQL `state` is `open` — it picks the CTA label,
 * so an entitled learner on a paid course isn't told "first free lesson".
 * For an anonymous visitor the two coincide. Both are false for a course
 * with no lessons: a claim about nothing has no evidence behind it.
 */
export function courseTotals(lessons: readonly PublicCourseLesson[]): CourseTotals {
  const lessonCount = lessons.length;
  const allFree = lessonCount > 0 && lessons.every((l) => l.accessLevel === "anyone");
  const allOpen = lessonCount > 0 && lessons.every((l) => l.state === "open");
  const totalMinutes =
    lessonCount > 0 && lessons.every((l) => l.estimatedMinutes !== null)
      ? lessons.reduce((sum, l) => sum + (l.estimatedMinutes ?? 0), 0)
      : null;
  const exerciseCount = lessons.reduce((sum, l) => sum + l.itemCount, 0);
  return { lessonCount, exerciseCount, totalMinutes, allFree, allOpen };
}

export type LessonNav<T> = { position: number; total: number; next: T | null };

/**
 * "Урок N из M" and the next-lesson link for the lesson page
 * (docs/decisions/0079 D5), from the course's lessons already in display
 * order. Position is the 1-based INDEX in that list, never the ordinal:
 * ordinals are display order only, neither unique nor gapless (migration
 * 041's comment on `lessons.ordinal`), so "ordinal 30" is not "lesson 30".
 * `null` when the slug isn't in the list — the caller shows no position
 * rather than a wrong one.
 */
export function lessonNav<T extends { slug: string }>(lessons: readonly T[], slug: string): LessonNav<T> | null {
  const index = lessons.findIndex((l) => l.slug === slug);
  if (index === -1) return null;
  return { position: index + 1, total: lessons.length, next: lessons[index + 1] ?? null };
}
