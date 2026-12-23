/**
 * Where the course-complete card and the course hero send a learner who has
 * finished a course (docs/decisions/0354 Decision 2): "What's next?" for every
 * course the spec lists, in a package or outside them; null for the rest
 * (teacher courses, cohorts, courses the spec does not name), which keep
 * PROG-008's "Next course". Server-side only: the data it reads must not reach
 * a lesson's client bundle.
 */
import { OUTSIDE, packageOf } from "./data";

export function whatsNextPath(courseSlug: string): string | null {
  const known = packageOf(courseSlug) !== null || Object.hasOwn(OUTSIDE, courseSlug);
  return known ? `/courses/${courseSlug}/next` : null;
}
