"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { AttemptsByLessonSlug } from "@/lib/coursePageProgress";
import type { LessonCourseContext } from "@/lib/courseCompletion";
import { anonAttemptSummary, anonStoreSnapshot, parseAnonSnapshot } from "@/lib/lessonPlayer/anonProgress";

const EMPTY_SNAPSHOT = "";
const NEVER_CHANGES = () => () => {};

function readStore(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * PROG-008 — the learner's per-lesson summary for this course: the server's
 * for a signed-in learner, else built from this browser's attempt, opens and
 * listens stores (PROG-003's `anonAttemptSummary`, over the lessons open to the
 * visitor). The server snapshot is empty, so the first client render matches
 * the server HTML. getSnapshot re-reads on every render, so attempts this
 * session wrote are picked up with the next answer; the session's own result
 * is folded in by the caller either way.
 *
 * Moved out of CourseAwareCompletion for the lesson sidebar's course panel
 * (docs/decisions/0265); both are lazy chunks and now share this module.
 */
export function useCourseAttempts(course: LessonCourseContext): AttemptsByLessonSlug {
  const anonymous = course.attempts === null;
  const snapshot = useSyncExternalStore(
    NEVER_CHANGES,
    () => (anonymous ? anonStoreSnapshot(readStore) : EMPTY_SNAPSHOT),
    () => EMPTY_SNAPSHOT,
  );
  return useMemo(() => {
    if (course.attempts) return course.attempts;
    const { attempts, opens, listens } =
      snapshot === EMPTY_SNAPSHOT ? { attempts: [], opens: [], listens: [] } : parseAnonSnapshot(snapshot);
    const local = course.lessons.flatMap((l) =>
      l.state === "open" && l.versionId
        ? [{ slug: l.slug, versionId: l.versionId, itemCount: l.itemCount, audioCount: l.audioCount }]
        : [],
    );
    return anonAttemptSummary(local, attempts, opens, listens);
  }, [course, snapshot]);
}
