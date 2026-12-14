/**
 * The Studio top bar's trail (docs/decisions/0259 Decision 3): built from the
 * path below /studio and the course and lesson titles the @crumbs slot read.
 * Pure, so every path's trail is tested without a server.
 *
 * The last crumb has no href: it is the current page. On a page deeper than
 * anything named here the trail ends in its section's link, so there is
 * always a way back.
 */
export type Crumb = { label: string; href?: string };

export type CrumbTitles = { course?: string | null; lesson?: string | null };

/** Section roots, by the first segment under /studio, with the sidebar's labels. */
const SECTIONS: Record<string, string> = {
  courses: "Courses",
  reviews: "Reviews",
  writing: "Reviews",
  voice: "Reviews",
  "writing-checks": "Reviews",
  learners: "Learners",
  homework: "Homework",
  messages: "Messages",
  calendar: "Calendar",
  authors: "Authors",
  catalogue: "Catalogue",
  access: "Free access",
  topics: "Topics",
  costs: "Costs",
  guide: "Guide",
};

/** What a course's sub-page is called, by its segment after the course id. */
const COURSE_PAGES: Record<string, string> = {
  runs: "Runs and calls",
  stats: "Stats",
};

/** What a lesson's sub-page is called, by its segment after the lesson id. */
const LESSON_PAGES: Record<string, string> = {
  preview: "Preview",
  visitor: "Visitor view",
};

const COURSES: Crumb = { label: "Courses", href: "/studio/courses" };

/** Drops the last crumb's href: it is the page itself. */
function current(trail: Crumb[]): Crumb[] {
  if (trail.length === 0) return trail;
  const last = trail[trail.length - 1];
  return [...trail.slice(0, -1), { label: last.label }];
}

function courseTrail(rest: string[], titles: CrumbTitles): Crumb[] {
  const [courseId, sub, lessonId, lessonSub] = rest;
  const coursePath = `/studio/courses/${courseId}`;
  const trail: Crumb[] = [COURSES, { label: titles.course || "Course", href: coursePath }];
  if (sub === undefined) return current(trail);
  if (sub === "lessons" && lessonId) {
    const lessonPath = `${coursePath}/lessons/${lessonId}`;
    trail.push({ label: titles.lesson || "Lesson", href: lessonPath });
    if (lessonSub === undefined) return current(trail);
    const page = LESSON_PAGES[lessonSub];
    return page ? current([...trail, { label: page }]) : trail;
  }
  const page = COURSE_PAGES[sub];
  return page ? current([...trail, { label: page }]) : trail;
}

/** `segments` are the path's parts after `/studio` (empty for the inbox). */
export function studioTrail(segments: string[], titles: CrumbTitles = {}): Crumb[] {
  const [section, ...rest] = segments;
  if (section === undefined) return [{ label: "Inbox" }];
  if (section === "courses" && rest.length > 0) return courseTrail(rest, titles);
  if (section === "imports") {
    const trail: Crumb[] = [COURSES, { label: "Imports", href: "/studio/imports" }];
    if (rest.length === 0) return current(trail);
    if (rest[0] === "new" && rest.length === 1) return current([...trail, { label: "New import" }]);
    return trail;
  }
  const label = SECTIONS[section];
  if (!label) return [{ label: "Studio" }];
  const root: Crumb = { label, href: `/studio/${section}` };
  return rest.length === 0 ? current([root]) : [root];
}
