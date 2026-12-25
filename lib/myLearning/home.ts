/**
 * The My learning page's main block and its "My courses" list (docs/decisions/0362). Pure: every
 * input is a row lib/learnerHomeData.ts already read under the learner's own session, and nothing
 * here decides access. A lesson's `open` is its SQL state (`course_lesson_states`, 055), never
 * recomputed (docs/handoff.md, "Entitlement is decided in one place").
 */

/** What these rules read of one listed course; lib/learnerHomeData.ts's HomeCourseCard fits. */
export type MyCourseInput = {
  course: { id: string; slug: string };
  /** A `course_entitlements` row (purchase, package or grant). */
  granted: boolean;
  /** Live (non-revoked) run enrolments. */
  enrolments: readonly unknown[];
  /** `attempted` is the number of COMPLETED lessons (lib/coursePageProgress.ts, 0143). */
  progress: { attempted: number; total: number };
  /** Where Continue opens (lib/continueLesson.ts); null until the learner engages with the course. */
  continueLesson: { slug: string } | null;
  /** The latest `lesson_opens.last_opened_at` over the course's lessons; null when none was opened. */
  lastOpenedAt: string | null;
  /** The course's published lessons in course order. */
  lessons: readonly { slug: string; complete: boolean; open: boolean }[];
};

export type CourseStatus = "in_progress" | "not_started" | "finished";

/** A purchase, a package or a grant, or a live run enrolment. An access pass does not count (0362). */
export function isPurchased(c: Pick<MyCourseInput, "granted" | "enrolments">): boolean {
  return c.granted || c.enrolments.length > 0;
}

/** Every lesson complete. A course with no published lesson is never finished. */
export function isFinished(c: Pick<MyCourseInput, "progress">): boolean {
  return c.progress.total > 0 && c.progress.attempted >= c.progress.total;
}

/**
 * Finished; else in progress when there is a lesson to continue or a lesson already complete (a
 * course whose remaining lessons are closed to the learner still has progress, so it is not "Not
 * started"); else not started.
 */
export function courseStatus(c: MyCourseInput): CourseStatus {
  if (isFinished(c)) return "finished";
  if (c.continueLesson !== null || c.progress.attempted > 0) return "in_progress";
  return "not_started";
}

/** The 1-based position of the Continue lesson in the course; else the next lesson after the completed ones. */
export function lessonNumber(c: MyCourseInput): number {
  const i = c.continueLesson ? c.lessons.findIndex((l) => l.slug === c.continueLesson!.slug) : -1;
  if (i >= 0) return i + 1;
  return Math.min(c.progress.total, c.progress.attempted + 1);
}

export type Segment = "done" | "current" | "todo";

/** One segment per lesson: the Continue lesson is current, else a complete lesson is done. */
export function segments(c: MyCourseInput): Segment[] {
  const current = c.continueLesson?.slug ?? null;
  return c.lessons.map((l) => (l.slug === current ? "current" : l.complete ? "done" : "todo"));
}

/** Latest opened first; a course never opened goes after every opened one, in the home's order. */
function byLatestOpen<T extends MyCourseInput>(cards: readonly T[]): T[] {
  return cards
    .map((c, i) => ({ c, i }))
    .sort((a, b) => {
      const x = a.c.lastOpenedAt;
      const y = b.c.lastOpenedAt;
      if (x !== y) {
        if (x === null) return 1;
        if (y === null) return -1;
        const d = Date.parse(y) - Date.parse(x);
        if (d !== 0) return d;
      }
      return a.i - b.i;
    })
    .map(({ c }) => c);
}

/** In progress for the main block: a lesson to continue, and not finished. */
function continuable(c: MyCourseInput): boolean {
  return c.continueLesson !== null && !isFinished(c);
}

export type MainBlock<T extends MyCourseInput> =
  | { kind: "new" }
  | { kind: "continue"; card: T; lessonNumber: number }
  | { kind: "start"; card: T; href: string }
  | { kind: "choose" };

/**
 * The one block at the top of /my:
 * - new: the home lists no course;
 * - continue: the in-progress course opened most recently;
 * - start: nothing in progress, and a purchased course not started, the first in the home's order;
 * - choose: anything else (every course finished, or nothing left that can be continued or started).
 */
export function pickMain<T extends MyCourseInput>(cards: readonly T[]): MainBlock<T> {
  if (cards.length === 0) return { kind: "new" };
  const [latest] = byLatestOpen(cards.filter(continuable));
  if (latest) return { kind: "continue", card: latest, lessonNumber: lessonNumber(latest) };
  const start = cards.find((c) => isPurchased(c) && courseStatus(c) === "not_started");
  if (start) return { kind: "start", card: start, href: startHref(start) };
  return { kind: "choose" };
}

/** "Start the course": its first lesson the learner can open, else the course page. */
export function startHref(c: MyCourseInput): string {
  const first = c.lessons.find((l) => l.open);
  return first ? `/courses/${c.course.slug}/${first.slug}` : `/courses/${c.course.slug}`;
}

/**
 * Every listed course except the main block's: in progress (latest opened first), then purchased
 * and not started, then any other not started, then finished, each in the home's order.
 */
export function myCourses<T extends MyCourseInput>(cards: readonly T[], mainId: string | null): T[] {
  const rest = cards.filter((c) => c.course.id !== mainId);
  const of = (s: CourseStatus) => rest.filter((c) => courseStatus(c) === s);
  const notStarted = of("not_started");
  return [
    ...byLatestOpen(of("in_progress")),
    ...notStarted.filter(isPurchased),
    ...notStarted.filter((c) => !isPurchased(c)),
    ...of("finished"),
  ];
}

/** The main block's course id, for leaving it out of My courses. */
export function mainCourseId<T extends MyCourseInput>(main: MainBlock<T>): string | null {
  return main.kind === "continue" || main.kind === "start" ? main.card.course.id : null;
}
