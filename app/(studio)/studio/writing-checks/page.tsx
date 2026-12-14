import Link from "next/link";
import { notFound } from "next/navigation";
import { canEnterStudio, getCourseAccess } from "@/lib/courseAccess";
import { listAuthoredCourses } from "@/lib/courseAuthoring";
import { createClient } from "@/lib/supabase/server";
import { pageCount, parseVoiceListFilters, voiceListQuery } from "@/lib/voice/analysis/studioList";
import { listWritingChecks } from "@/lib/writing/analysis/studioRead";
import { LocalTime, LocalTimeZone } from "@/app/(studio)/studio/courses/[id]/LocalTime";
import { VoiceFilters } from "../voice/VoiceFilters";
import { ReviewsTabs } from "../ReviewsTabs";

// /studio/writing-checks — every finished AI check on a writing task on the courses the caller
// edits (docs/decisions/0314), the voice list's twin (/studio/voice, 0190). Rows come from
// writing_checks under the caller's own session (migration 130's editor policy: finished checks
// made after its cutoff); the course scope is applied explicitly as well, because 129's owner
// policy lets a caller read their OWN checks on courses they do not edit. getCourseAccess() is the
// page gate (the Studio layout's too), not the data boundary. Read only: nothing to act on, so no
// badge and no inbox row.

export const metadata = { title: "AI feedback on writing" };

const ROW_LINK = "block rounded-2xl border border-border bg-card px-4 py-3 space-y-1 hover:bg-accent transition-colors";
const PAGE_LINK = "inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-medium hover:bg-accent";
const BASE = "/studio/writing-checks";

export default async function WritingChecksPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await getCourseAccess();
  if (!canEnterStudio(access)) notFound();

  const filters = parseVoiceListFilters(await searchParams);
  const supabase = await createClient();
  const courseIds = access.isAdmin ? null : access.editableCourseIds;
  const [{ items, total }, courses] = await Promise.all([
    listWritingChecks(supabase, courseIds, filters),
    listAuthoredCourses(courseIds ?? undefined),
  ]);
  const pages = pageCount(total);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="space-y-3">
        <ReviewsTabs tab="checks" />
        <div>
          <h1 className="text-2xl font-bold text-foreground">AI feedback on writing</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Every text a learner checked with AI on a writing task of your courses, practice ones too. Open one to
            read the text and the feedback they got.
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Checks made before learners were told authors can read them stay private. Times are in your timezone (
            <LocalTimeZone />
            ).
          </p>
        </div>
        {courses.length > 0 && (
          <VoiceFilters
            basePath={BASE}
            course={filters.course}
            courses={courses.map((c) => ({ id: c.id, title: c.title }))}
          />
        )}
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">
          Checked texts <span className="text-muted-foreground font-normal">({total})</span>
        </h2>
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-muted-foreground rounded-2xl border border-dashed border-border text-sm text-center px-4">
            {filters.course || filters.page > 1
              ? "Nothing matches these filters."
              : "No checked texts yet. They appear here once a learner presses “Check with AI” on a writing task."}
          </div>
        ) : (
          <ul className="space-y-2">
            {items.map((r) => (
              <li key={r.checkId}>
                <Link href={`${BASE}/${r.checkId}`} prefetch={false} className={ROW_LINK}>
                  <span className="block text-sm font-semibold text-foreground break-all">{r.learner}</span>
                  <p className="text-xs text-muted-foreground break-words">
                    {r.courseTitle} · {r.lessonTitle}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Checked <LocalTime iso={r.checkedAt} />
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {pages > 1 && (
          <nav className="flex items-center justify-between gap-2 pt-1" aria-label="Pages">
            {filters.page > 1 ? (
              <Link href={`${BASE}${voiceListQuery({ ...filters, page: filters.page - 1 })}`} className={PAGE_LINK}>
                Newer
              </Link>
            ) : (
              <span />
            )}
            <span className="text-xs text-muted-foreground">
              Page {filters.page} of {pages}
            </span>
            {filters.page < pages ? (
              <Link href={`${BASE}${voiceListQuery({ ...filters, page: filters.page + 1 })}`} className={PAGE_LINK}>
                Older
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </section>
    </div>
  );
}
